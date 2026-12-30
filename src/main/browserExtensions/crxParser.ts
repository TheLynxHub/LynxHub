import {createHash} from 'node:crypto';
import path from 'node:path';

export interface ParsedCrx {
  zipBuffer: Buffer;
  publicKey: Buffer | null;
  extensionId: string | null;
  crxVersion: 2 | 3 | null;
}

const CRX_MAGIC = 'Cr24';
const ZIP_LOCAL_HEADER_MAGIC = 0x04034b50; // PK\x03\x04
const ZIP_EMPTY_ARCHIVE_MAGIC = 0x06054b50; // PK\x05\x06
const ID_ALPHABET_START = 'a'.charCodeAt(0);

/**
 * Converts the first 16 bytes of a hash/ID buffer into Chromium's 32-char a..p extension ID.
 */
export function bytesToExtensionId(bytes: Uint8Array): string {
  if (bytes.length < 16) {
    throw new Error(`Expected at least 16 bytes to derive extension ID, got ${bytes.length}`);
  }

  let id = '';
  for (let i = 0; i < 16; i++) {
    const byte = bytes[i];
    id += String.fromCharCode(ID_ALPHABET_START + (byte >> 4));
    id += String.fromCharCode(ID_ALPHABET_START + (byte & 0x0f));
  }
  return id;
}

/**
 * Derives the canonical 32-character Chrome extension ID from a DER public key (Buffer or base64 string).
 */
export function deriveExtensionIdFromPublicKey(publicKey: Buffer | string): string {
  const keyBytes = typeof publicKey === 'string' ? Buffer.from(publicKey, 'base64') : publicKey;
  if (keyBytes.length === 0) {
    throw new Error('Cannot derive extension ID from an empty public key');
  }

  const hash = createHash('sha256').update(keyBytes).digest();
  return bytesToExtensionId(hash);
}

/**
 * Derives a deterministic 32-character extension ID from an unpacked directory path,
 * matching Chromium's crx_file::id_util::GenerateIdForPath normalization rules.
 */
export function deriveExtensionIdFromPath(dirPath: string): string {
  let normalized = path.resolve(dirPath);

  // Strip trailing separator unless the path is a filesystem root (e.g. "/" or "C:\")
  const parsed = path.parse(normalized);
  if (normalized.length > parsed.root.length && normalized.endsWith(path.sep)) {
    normalized = normalized.slice(0, -1);
  }

  if (process.platform === 'win32') {
    // Chromium uppercases Windows drive letters and hashes UTF-16LE bytes of the native FilePath
    if (/^[a-z]:/.test(normalized)) {
      normalized = normalized[0].toUpperCase() + normalized.slice(1);
    }
    const hash = createHash('sha256').update(Buffer.from(normalized, 'utf16le')).digest();
    return bytesToExtensionId(hash);
  }

  const hash = createHash('sha256').update(Buffer.from(normalized, 'utf8')).digest();
  return bytesToExtensionId(hash);
}

function isZipBuffer(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  const sig = buffer.readUInt32LE(0);
  return sig === ZIP_LOCAL_HEADER_MAGIC || sig === ZIP_EMPTY_ARCHIVE_MAGIC;
}

interface ProtoField {
  fieldNumber: number;
  wireType: number;
  bytes?: Buffer;
}

/**
 * Minimal, bounds-checked protobuf wire-format scanner for CRX3 headers.
 * Only length-delimited payloads are retained; all other wire types are safely skipped.
 */
function readProtobufFields(buf: Buffer): ProtoField[] {
  const fields: ProtoField[] = [];
  let pos = 0;

  const readVarint = (): number => {
    let value = 0;
    let multiplier = 1;
    let bytesRead = 0;

    while (pos < buf.length) {
      if (bytesRead >= 10) {
        throw new Error('Malformed protobuf varint in CRX3 header');
      }
      const byte = buf[pos++];
      value += (byte & 0x7f) * multiplier;
      if ((byte & 0x80) === 0) {
        return value;
      }
      multiplier *= 128;
      bytesRead++;
    }

    throw new Error('Unexpected end of CRX3 header while reading protobuf varint');
  };

  while (pos < buf.length) {
    const tag = readVarint();
    const wireType = tag & 0x07;
    const fieldNumber = Math.floor(tag / 8);

    if (fieldNumber <= 0) {
      throw new Error('Invalid protobuf field number in CRX3 header');
    }

    switch (wireType) {
      case 0: // Varint
        readVarint();
        fields.push({fieldNumber, wireType});
        break;
      case 1: // 64-bit
        if (pos + 8 > buf.length) throw new Error('Truncated 64-bit field in CRX3 header');
        pos += 8;
        fields.push({fieldNumber, wireType});
        break;
      case 2: {
        // Length-delimited
        const length = readVarint();
        if (length < 0 || pos + length > buf.length) {
          throw new Error('Truncated length-delimited field in CRX3 header');
        }
        const bytes = buf.subarray(pos, pos + length);
        pos += length;
        fields.push({fieldNumber, wireType, bytes});
        break;
      }
      case 5: // 32-bit
        if (pos + 4 > buf.length) throw new Error('Truncated 32-bit field in CRX3 header');
        pos += 4;
        fields.push({fieldNumber, wireType});
        break;
      default:
        throw new Error(`Unsupported protobuf wire type ${wireType} in CRX3 header`);
    }
  }

  return fields;
}

function parseCrx3Header(headerBuf: Buffer): {publicKey: Buffer | null; extensionId: string | null} {
  const headerFields = readProtobufFields(headerBuf);
  const publicKeys: Buffer[] = [];
  let signedHeaderData: Buffer | undefined;

  for (const field of headerFields) {
    // Field 2 = repeated AsymmetricKeyProof sha256_with_rsa
    // Field 3 = repeated AsymmetricKeyProof sha256_with_ecdsa
    if ((field.fieldNumber === 2 || field.fieldNumber === 3) && field.bytes) {
      const proofFields = readProtobufFields(field.bytes);
      for (const proofField of proofFields) {
        if (proofField.fieldNumber === 1 && proofField.bytes && proofField.bytes.length > 0) {
          publicKeys.push(proofField.bytes);
        }
      }
    } else if (field.fieldNumber === 10000 && field.bytes) {
      signedHeaderData = field.bytes;
    }
  }

  let declaredCrxId: string | null = null;
  if (signedHeaderData) {
    const signedFields = readProtobufFields(signedHeaderData);
    for (const signedField of signedFields) {
      if (signedField.fieldNumber === 1 && signedField.bytes && signedField.bytes.length >= 16) {
        declaredCrxId = bytesToExtensionId(signedField.bytes);
        break;
      }
    }
  }

  if (declaredCrxId) {
    const matchedKey = publicKeys.find(pk => deriveExtensionIdFromPublicKey(pk) === declaredCrxId) ?? null;
    if (publicKeys.length > 0 && !matchedKey) {
      throw new Error(`CRX3 header contains no public key matching declared extension ID (${declaredCrxId})`);
    }
    return {publicKey: matchedKey, extensionId: declaredCrxId};
  }

  // Fallback when signed_header_data / crx_id is omitted
  const fallbackKey = publicKeys[0] ?? null;
  return {
    publicKey: fallbackKey,
    extensionId: fallbackKey ? deriveExtensionIdFromPublicKey(fallbackKey) : null,
  };
}

/**
 * Parses a CRX2, CRX3, or plain ZIP buffer into its underlying ZIP archive, public key, and extension ID.
 */
export function parseCrxBuffer(buffer: Buffer): ParsedCrx {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    throw new Error('Invalid extension archive: empty or too short');
  }

  if (isZipBuffer(buffer)) {
    return {
      zipBuffer: buffer,
      publicKey: null,
      extensionId: null,
      crxVersion: null,
    };
  }

  const magic = buffer.subarray(0, 4).toString('ascii');
  if (magic !== CRX_MAGIC) {
    throw new Error(`Unrecognized extension archive format (expected Cr24 or ZIP header, got "${magic}")`);
  }

  if (buffer.length < 12) {
    throw new Error('Invalid CRX archive: header truncated');
  }

  const version = buffer.readUInt32LE(4);

  if (version === 2) {
    if (buffer.length < 16) {
      throw new Error('Invalid CRX2 archive: header truncated');
    }

    const pubKeyLen = buffer.readUInt32LE(8);
    const sigLen = buffer.readUInt32LE(12);
    const zipOffset = 16 + pubKeyLen + sigLen;

    if (pubKeyLen === 0 || zipOffset > buffer.length) {
      throw new Error('Invalid CRX2 archive: public key or signature bounds exceed file size');
    }

    const publicKey = buffer.subarray(16, 16 + pubKeyLen);
    const zipBuffer = buffer.subarray(zipOffset);

    if (!isZipBuffer(zipBuffer)) {
      throw new Error('Invalid CRX2 archive: payload after header is not a valid ZIP archive');
    }

    return {
      zipBuffer,
      publicKey,
      extensionId: deriveExtensionIdFromPublicKey(publicKey),
      crxVersion: 2,
    };
  }

  if (version === 3) {
    const headerLen = buffer.readUInt32LE(8);
    const zipOffset = 12 + headerLen;

    if (headerLen === 0 || zipOffset > buffer.length) {
      throw new Error('Invalid CRX3 archive: protobuf header length exceeds file size');
    }

    const headerBuf = buffer.subarray(12, zipOffset);
    const zipBuffer = buffer.subarray(zipOffset);

    if (!isZipBuffer(zipBuffer)) {
      throw new Error('Invalid CRX3 archive: payload after header is not a valid ZIP archive');
    }

    const {publicKey, extensionId} = parseCrx3Header(headerBuf);
    return {
      zipBuffer,
      publicKey,
      extensionId,
      crxVersion: 3,
    };
  }

  throw new Error(`Unsupported CRX format version: ${version}`);
}
