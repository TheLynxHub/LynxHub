#!/usr/bin/env python3
"""Merge electron-builder release yml files from multiple architectures."""

import re
from pathlib import Path


def extract_files(content: str, dmg_only: bool = False) -> list[str]:
    """Extract file entries (url, sha512, size) from yml content."""
    lines = content.split('\n')
    files = []
    in_files = False
    capture = False

    for line in lines:
        if line.startswith('files:'):
            in_files = True
            continue
        if in_files and line and not line.startswith(' '):
            break
        if in_files and line.startswith('  - url:'):
            url = line.strip()
            if dmg_only:
                capture = url.endswith('.dmg')
            else:
                capture = True
            if capture:
                files.append(line)
            continue
        if in_files and capture and re.match(r'^    (sha512|size):', line):
            files.append(line)

    return files


def get_yml_value(content: str, key: str) -> str | None:
    """Extract a top-level value from yml content."""
    for line in content.split('\n'):
        if line.startswith(f'{key}:'):
            return line
    return None


def get_dmg_info(content: str) -> tuple[str | None, str | None]:
    """Extract DMG path and sha512 from yml content."""
    lines = content.split('\n')
    dmg_path = None
    dmg_sha = None

    for i, line in enumerate(lines):
        if '  - url:' in line and line.strip().endswith('.dmg'):
            dmg_path = line.split('url:')[1].strip()
            if i + 1 < len(lines) and 'sha512:' in lines[i + 1]:
                dmg_sha = lines[i + 1].split('sha512:')[1].strip()
            break

    return dmg_path, dmg_sha


def merge_yml(platform: str, output_file: str, x64_file: Path | None, arm64_file: Path | None) -> str | None:
    """Merge yml files for a platform (x64 first, x64 as default)."""
    x64_content = x64_file.read_text() if x64_file and x64_file.exists() else None
    arm64_content = arm64_file.read_text() if arm64_file and arm64_file.exists() else None

    if x64_content and arm64_content:
        print(f'Merging {platform} yml files...')
        version = get_yml_value(x64_content, 'version')
        release_date = get_yml_value(x64_content, 'releaseDate')

        lines = [version, 'files:']
        lines.extend(extract_files(x64_content))
        lines.extend(extract_files(arm64_content))

        path_line = get_yml_value(x64_content, 'path')
        sha_line = get_yml_value(x64_content, 'sha512')
        if path_line:
            lines.append(path_line)
        if sha_line:
            lines.append(sha_line)
        lines.append(release_date)

        return '\n'.join(filter(None, lines)) + '\n'

    elif x64_content:
        print(f'Only x64 {platform} yml found, using as-is')
        return x64_content.replace('-x64.yml', '.yml')

    elif arm64_content:
        print(f'Only arm64 {platform} yml found, using as-is')
        return arm64_content.replace('-arm64.yml', '.yml')

    return None


def merge_yml_mac(output_file: str, x64_file: Path | None, arm64_file: Path | None) -> str | None:
    """Merge macOS yml files (ARM first, ARM as default, DMG only)."""
    x64_content = x64_file.read_text() if x64_file and x64_file.exists() else None
    arm64_content = arm64_file.read_text() if arm64_file and arm64_file.exists() else None

    if arm64_content and x64_content:
        print('Merging macOS yml files (ARM first, DMG only)...')
        version = get_yml_value(arm64_content, 'version')
        release_date = get_yml_value(arm64_content, 'releaseDate')

        lines = [version, 'files:']
        lines.extend(extract_files(arm64_content, dmg_only=True))
        lines.extend(extract_files(x64_content, dmg_only=True))

        dmg_path, dmg_sha = get_dmg_info(arm64_content)
        if dmg_path:
            lines.append(f'path: {dmg_path}')
        if dmg_sha:
            lines.append(f'sha512: {dmg_sha}')
        lines.append(release_date)

        return '\n'.join(filter(None, lines)) + '\n'

    elif arm64_content:
        print('Only arm64 macOS yml found, filtering to DMG only')
        return build_single_mac_yml(arm64_content)

    elif x64_content:
        print('Only x64 macOS yml found, filtering to DMG only')
        return build_single_mac_yml(x64_content)

    return None


def build_single_mac_yml(content: str) -> str:
    """Build macOS yml from single architecture (DMG only)."""
    version = get_yml_value(content, 'version')
    release_date = get_yml_value(content, 'releaseDate')

    lines = [version, 'files:']
    lines.extend(extract_files(content, dmg_only=True))

    dmg_path, dmg_sha = get_dmg_info(content)
    if dmg_path:
        lines.append(f'path: {dmg_path}')
    if dmg_sha:
        lines.append(f'sha512: {dmg_sha}')
    lines.append(release_date)

    return '\n'.join(filter(None, lines)) + '\n'


def find_yml_file(directory: Path, pattern: str) -> Path | None:
    """Find a yml file matching the pattern."""
    matches = list(directory.glob(pattern))
    return matches[0] if matches else None


def main():
    yml_dir = Path('yml-files')
    merged_dir = Path('merged')
    merged_dir.mkdir(exist_ok=True)

    print(f'Looking for yml files in: {yml_dir}')
    if yml_dir.exists():
        print(f'Found files: {list(yml_dir.glob("*.yml"))}')

    # Windows: merge x64 and arm64
    win_x64 = find_yml_file(yml_dir, 'latest-x64.yml')
    win_arm64 = find_yml_file(yml_dir, 'latest-arm64.yml')
    win_merged = merge_yml('Windows', 'latest.yml', win_x64, win_arm64)
    if win_merged:
        (merged_dir / 'latest.yml').write_text(win_merged)

    # Linux: keep separate files
    linux_x64 = find_yml_file(yml_dir, 'latest-linux-x64.yml')
    if linux_x64 and linux_x64.exists():
        print('Creating latest-linux.yml (x64 only)...')
        content = linux_x64.read_text().replace('-x64', '')
        (merged_dir / 'latest-linux.yml').write_text(content)

    linux_arm64 = find_yml_file(yml_dir, 'latest-linux-arm64.yml')
    if linux_arm64 and linux_arm64.exists():
        print('Creating latest-linux-arm64.yml...')
        (merged_dir / 'latest-linux-arm64.yml').write_text(linux_arm64.read_text())

    # macOS: merge with ARM first, DMG only
    mac_x64 = find_yml_file(yml_dir, 'latest-mac-x64.yml')
    mac_arm64 = find_yml_file(yml_dir, 'latest-mac-arm64.yml')
    mac_merged = merge_yml_mac('latest-mac.yml', mac_x64, mac_arm64)
    if mac_merged:
        (merged_dir / 'latest-mac.yml').write_text(mac_merged)

    # Print results
    print('\nMerged yml files:')
    for f in merged_dir.glob('*.yml'):
        print(f'\n=== {f} ===')
        print(f.read_text())


if __name__ == '__main__':
    main()
