import {
  Button,
  Chip,
  CloseButton,
  Description,
  Input,
  Key,
  Label,
  ListBox,
  NumberField,
  Select,
  Separator,
  Switch,
  TextArea,
} from '@heroui/react';
import {CustomArg} from '@lynx_common/types';
import {ArgumentType} from '@lynx_common/types/plugins/modules';
import filesIpc from '@lynx_shared/ipc/files';
import {useTranslation} from '@lynx_shared/localization';
import {
  CloseCircleIcon,
  HomeAddIcon,
  NotesIcon,
  Pen2Icon,
  SettingsMinimalisticIcon,
  TrashBin2Icon,
} from '@solar-icons/react/bold-duotone';
import {CheckReadIcon, UnreadIcon} from '@solar-icons/react/linear';
import {AnimatePresence, motion, useReducedMotion} from 'framer-motion';
import {Dispatch, SetStateAction, useMemo} from 'react';

type ActionButtonProps = {
  isAdded: boolean;
  addItem: (item: CustomArg) => void;
  item: CustomArg;
  shouldReduceMotion: boolean | null;
};

function ActionButton({isAdded, addItem, item, shouldReduceMotion}: ActionButtonProps) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {isAdded ? (
        <motion.div
          exit={{
            opacity: 0,
            scale: shouldReduceMotion ? 1 : 0.94,
            transition: {duration: 0.1, ease: [0.23, 1, 0.32, 1]},
          }}
          key="added"
          initial={{opacity: 0, scale: shouldReduceMotion ? 1 : 0.94}}
          animate={{opacity: 1, scale: 1, transition: {duration: 0.15, ease: [0.23, 1, 0.32, 1]}}}>
          <Button size="sm" variant="ghost" className="text-success" isDisabled isIconOnly>
            <CheckReadIcon className="size-4.5" />
          </Button>
        </motion.div>
      ) : (
        <motion.div
          exit={{
            opacity: 0,
            scale: shouldReduceMotion ? 1 : 0.94,
            transition: {duration: 0.1, ease: [0.23, 1, 0.32, 1]},
          }}
          key="not-added"
          initial={{opacity: 0, scale: shouldReduceMotion ? 1 : 0.94}}
          animate={{opacity: 1, scale: 1, transition: {duration: 0.15, ease: [0.23, 1, 0.32, 1]}}}>
          <Button size="sm" variant="secondary" onPress={() => addItem(item)} isIconOnly>
            <UnreadIcon className="size-4.5" />
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type RenderProps = {
  item: CustomArg;
  isAdded: boolean;
  setCustomList: Dispatch<SetStateAction<CustomArg[]>>;
  addItem: (item: CustomArg) => void;
  removeItem: (item: CustomArg) => void;
};

export default function RenderCustomItem({item, isAdded, setCustomList, addItem, removeItem}: RenderProps) {
  const {t, locale, direction} = useTranslation();
  const shouldReduceMotion = useReducedMotion();

  const itemTypes = useMemo<{id: string; label: string; description: string}[]>(
    () => [
      {
        label: t('card.modals.arguments.types.input.label', 'Text Input'),
        id: 'Input',
        description: t('card.modals.arguments.types.input.desc', 'Text input field for free-form text entries'),
      },
      {
        label: t('card.modals.arguments.types.number.label', 'Number'),
        id: 'Number',
        description: t('card.modals.arguments.types.number.desc', 'Input field for numeric values only'),
      },
      {
        label: t('card.modals.arguments.types.directory.label', 'Folder'),
        id: 'Directory',
        description: t('card.modals.arguments.types.directory.desc', 'Select a folder from the system'),
      },
      {
        label: t('card.modals.arguments.types.file.label', 'File'),
        id: 'File',
        description: t('card.modals.arguments.types.file.desc', 'Select a file from the system'),
      },
      {
        label: t('card.modals.arguments.types.checkbox.label', 'Boolean'),
        id: 'CheckBox',
        description: t(
          'card.modals.arguments.types.checkbox.desc',
          'Value that is either present (enabled) or absent (disabled)',
        ),
      },
      {
        label: t('card.modals.arguments.types.dropdown.label', 'Select'),
        id: 'DropDown',
        description: t('card.modals.arguments.types.dropdown.desc', 'Select from a predefined list of values'),
      },
    ],
    [t, locale],
  );

  const isTargetItem = (listItem: CustomArg) => (item.id ? listItem.id === item.id : listItem.name === item.name);

  const onNameChange = (value: string) => {
    setCustomList(prevState =>
      prevState.map(listItem => {
        return !isTargetItem(listItem) ? listItem : {...listItem, name: value};
      }),
    );
  };

  const onDefaultValueChange = (value: any) => {
    setCustomList(prevState =>
      prevState.map(listItem => {
        if (!isTargetItem(listItem)) return listItem;
        const extraUpdates: Partial<CustomArg> = {};
        if (listItem.type === 'DropDown' && typeof value === 'string') {
          extraUpdates.values = value
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        }
        return {...listItem, defaultValue: value, ...extraUpdates};
      }),
    );
  };

  const onTypeChange = (key: Key | null) => {
    if (!key || typeof key === 'number') return;

    const targetKey = key as ArgumentType;
    setCustomList(prevState =>
      prevState.map(listItem => {
        if (!isTargetItem(listItem)) return listItem;
        let nextDefaultValue = listItem.defaultValue;
        let nextValues = listItem.values;
        if (targetKey === 'CheckBox') {
          nextDefaultValue = typeof listItem.defaultValue === 'boolean' ? listItem.defaultValue : true;
        } else if (targetKey === 'DropDown' && typeof listItem.defaultValue === 'string') {
          nextValues = listItem.defaultValue
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        }
        return {...listItem, type: targetKey, defaultValue: nextDefaultValue, values: nextValues};
      }),
    );
  };

  const selectFolder = () => {
    filesIpc.openDlg({properties: ['openDirectory']}).then(selectedPath => {
      if (selectedPath) onDefaultValueChange(selectedPath);
    });
  };

  const selectFile = () => {
    filesIpc.openDlg({properties: ['openFile']}).then(selectedPath => {
      if (selectedPath) onDefaultValueChange(selectedPath);
    });
  };

  const clearDefaultValue = () => onDefaultValueChange(undefined);

  switch (item.kind) {
    case 'envVar':
    case 'commandLine':
      return (
        <motion.div
          exit={{
            opacity: 0,
            scale: shouldReduceMotion ? 1 : 0.98,
            transition: {duration: 0.14, ease: [0.23, 1, 0.32, 1]},
          }}
          transition={{layout: {duration: 0.2, ease: [0.23, 1, 0.32, 1]}}}
          className="text-sm bg-surface flex flex-col px-4 py-3 rounded-xl gap-y-2"
          initial={{translateY: shouldReduceMotion ? 0 : 6, opacity: 0, scale: shouldReduceMotion ? 1 : 0.98}}
          animate={{translateY: 0, opacity: 1, scale: 1, transition: {duration: 0.18, ease: [0.23, 1, 0.32, 1]}}}
          layout>
          <div className="flex justify-between items-center">
            <div
              className={
                `flex items-center gap-x-2 font-semibold ` +
                `${item.kind === 'envVar' ? 'text-accent' : 'text-LynxPurple/70'}`
              }>
              {item.kind === 'envVar' ? <HomeAddIcon /> : <SettingsMinimalisticIcon />}
              <span>
                {item.kind === 'envVar'
                  ? t('card.modals.arguments.envVar', 'Environment Variable')
                  : t('card.modals.arguments.commandLine', 'Command Line')}
              </span>
            </div>
            <div className="flex items-center gap-x-1">
              <ActionButton item={item} isAdded={isAdded} addItem={addItem} shouldReduceMotion={shouldReduceMotion} />
              <Button size="sm" variant="danger-soft" onPress={() => removeItem(item)} isIconOnly>
                <TrashBin2Icon className="size-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-x-4">
            <div className="flex items-center gap-x-2">
              <span className="shrink-0">{t('common.name', 'Name')}:</span>
              <Input value={item.name} variant="secondary" onChange={e => onNameChange(e.target.value)} />
            </div>

            <Separator className="my-3" orientation="vertical" />

            <div className="flex items-center gap-x-2 flex-1">
              <Select
                placeholder={t(
                  'card.modals.arguments.chooseArgProcessed',
                  'Choose how this argument will be processed',
                )}
                value={item.type}
                variant="secondary"
                onChange={onTypeChange}
                className="flex-row items-center"
                aria-label={t('card.modals.arguments.selectArgType', 'Select the argument type')}
                fullWidth>
                <Label>{t('common.type', 'Type')}:</Label>
                <Select.Trigger>
                  <Select.Value>{itemTypes.find(it => it.id === item.type)?.label}</Select.Value>
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox dir={direction}>
                    {itemTypes.map(item => (
                      <ListBox.Item id={item.id} key={item.id} textValue={item.label}>
                        <div className="flex flex-col">
                          <Label>{item.label}</Label>
                          <Description>{item.description}</Description>
                        </div>
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-x-2">
            {item.type === 'Input' && (
              <>
                <span className="shrink-0">{t('card.modals.arguments.defaultValue', 'Default Value')}:</span>
                <Input
                  spellCheck="false"
                  variant="secondary"
                  onChange={e => onDefaultValueChange(e.target.value)}
                  value={typeof item.defaultValue !== 'string' ? '' : item.defaultValue}
                  placeholder={t('card.modals.arguments.enterDefaultValue', 'Enter default value...')}
                  fullWidth
                />
              </>
            )}
            {item.type === 'Number' && (
              <>
                <span className="shrink-0">{t('card.modals.arguments.defaultValue', 'Default Value')}:</span>
                <NumberField
                  variant="secondary"
                  onChange={onDefaultValueChange}
                  aria-label={t('card.modals.arguments.numberValue', 'Number value')}
                  value={typeof item.defaultValue === 'string' ? 0 : item.defaultValue}
                  fullWidth>
                  <NumberField.Group>
                    <NumberField.DecrementButton />
                    <NumberField.Input />
                    <NumberField.IncrementButton />
                  </NumberField.Group>
                </NumberField>
              </>
            )}
            {item.type === 'Directory' && (
              <>
                <span className="shrink-0">{t('card.modals.arguments.folder', 'Folder')}:</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={selectFolder}
                  className={`justify-between ${item.defaultValue && 'text-foreground'}`}
                  fullWidth>
                  {item.defaultValue || t('card.modals.arguments.pressSetFolder', 'Press to set default folder...')}
                  {item.defaultValue && (
                    <Button size="sm" variant="ghost" className="size-6" onPress={clearDefaultValue} isIconOnly>
                      <CloseCircleIcon className="size-4" />
                    </Button>
                  )}
                </Button>
              </>
            )}
            {item.type === 'File' && (
              <>
                <span className="shrink-0">{t('card.modals.arguments.file', 'File')}:</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={selectFile}
                  className={`justify-between ${item.defaultValue && 'text-foreground'}`}
                  fullWidth>
                  {item.defaultValue || t('card.modals.arguments.pressSetFile', 'Press to set default file...')}
                  {item.defaultValue && (
                    <Button size="sm" variant="ghost" className="size-6" onPress={clearDefaultValue} isIconOnly>
                      <CloseCircleIcon className="size-4" />
                    </Button>
                  )}
                </Button>
              </>
            )}
            {item.type === 'CheckBox' && (
              <div className="flex items-center gap-x-2">
                <span className="shrink-0">{t('card.modals.arguments.defaultValue', 'Default Value')}:</span>
                <Switch
                  size="sm"
                  onChange={onDefaultValueChange}
                  isSelected={typeof item.defaultValue === 'boolean' ? item.defaultValue : true}
                  aria-label={t('card.modals.arguments.toggleBooleanDefault', 'Toggle boolean default value')}>
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                  </Switch.Content>
                </Switch>
                <span className="text-xs text-muted">
                  {(typeof item.defaultValue === 'boolean' ? item.defaultValue : true)
                    ? t('card.modals.arguments.trueEnabled', 'True (Enabled)')
                    : t('card.modals.arguments.falseDisabled', 'False (Disabled)')}
                </span>
              </div>
            )}
            {item.type === 'DropDown' && (
              <div className="flex flex-col w-full gap-y-2">
                <div className="flex items-center gap-x-2 w-full">
                  <span className="shrink-0">{t('card.modals.arguments.defaultValues', 'Default Values')}:</span>
                  <Input
                    placeholder={t(
                      'card.modals.arguments.enterCommaSeparated',
                      'Enter values comma separated (value1, value2)',
                    )}
                    spellCheck="false"
                    variant="secondary"
                    onChange={e => onDefaultValueChange(e.target.value)}
                    value={typeof item.defaultValue !== 'string' ? '' : item.defaultValue}
                    fullWidth
                  />
                </div>
                {item.defaultValue && (
                  <div className="flex items-center gap-x-2 flex-wrap">
                    <AnimatePresence mode="popLayout">
                      {typeof item.defaultValue === 'string' &&
                        item.defaultValue.split(',').map(value => {
                          const targetValue = value.trim();

                          if (!targetValue) return null;

                          const removeValue = () => {
                            const removedResult = (item.defaultValue as string)
                              .split(',')
                              .filter(v => v !== value)
                              .map(v => v.trim());
                            onDefaultValueChange(removedResult.join(', '));
                          };

                          return (
                            <motion.div
                              exit={{
                                opacity: 0,
                                scale: shouldReduceMotion ? 1 : 0.92,
                                transition: {duration: 0.12, ease: [0.23, 1, 0.32, 1]},
                              }}
                              key={value}
                              initial={{opacity: 0, scale: shouldReduceMotion ? 1 : 0.92}}
                              transition={{layout: {duration: 0.18, ease: [0.23, 1, 0.32, 1]}}}
                              animate={{opacity: 1, scale: 1, transition: {duration: 0.15, ease: [0.23, 1, 0.32, 1]}}}
                              layout>
                              <Chip size="sm" variant="soft" color="success">
                                <Chip.Label>{targetValue}</Chip.Label>
                                <CloseButton className="scale-70" onPress={removeValue} />
                              </Chip>
                            </motion.div>
                          );
                        })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      );
    case 'custom':
    case 'comment':
    default:
      return (
        <motion.div
          exit={{
            opacity: 0,
            scale: shouldReduceMotion ? 1 : 0.98,
            transition: {duration: 0.14, ease: [0.23, 1, 0.32, 1]},
          }}
          transition={{layout: {duration: 0.2, ease: [0.23, 1, 0.32, 1]}}}
          className="text-sm bg-surface flex flex-col px-4 py-3 rounded-xl gap-y-2"
          initial={{translateY: shouldReduceMotion ? 0 : 6, opacity: 0, scale: shouldReduceMotion ? 1 : 0.98}}
          animate={{translateY: 0, opacity: 1, scale: 1, transition: {duration: 0.18, ease: [0.23, 1, 0.32, 1]}}}
          layout>
          <div className="flex justify-between items-center">
            <div
              className={
                `flex items-center gap-x-2 font-semibold ` +
                `${item.kind === 'comment' ? 'text-warning-soft-foreground' : 'text-success-soft-foreground'}`
              }>
              {item.kind === 'comment' ? <Pen2Icon /> : <NotesIcon />}
              <span>
                {item.kind === 'comment'
                  ? t('card.modals.arguments.comment', 'Comment')
                  : t('card.modals.arguments.custom', 'Custom')}
              </span>
            </div>
            <div className="flex items-center gap-x-1">
              <ActionButton item={item} isAdded={isAdded} addItem={addItem} shouldReduceMotion={shouldReduceMotion} />
              <Button size="sm" variant="danger-soft" onPress={() => removeItem(item)} isIconOnly>
                <TrashBin2Icon className="size-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-x-4 size-full">
            <div className="flex items-center gap-x-2">
              <span className="shrink-0">{t('common.name', 'Name')}:</span>
              <Input value={item.name} variant="secondary" onChange={e => onNameChange(e.target.value)} />
            </div>
            <div className="flex items-center gap-x-2 flex-1">
              <span className="shrink-0">
                {item.kind === 'comment'
                  ? t('card.modals.arguments.commentText', 'Comment Text')
                  : t('card.modals.arguments.customData', 'Custom Data')}
                :
              </span>
              {item.kind === 'comment' ? (
                <Input
                  spellCheck="false"
                  variant="secondary"
                  value={item.defaultValue}
                  onChange={e => onDefaultValueChange(e.target.value)}
                  placeholder={t('card.modals.arguments.enterDefaultValue', 'Enter default value...')}
                  fullWidth
                />
              ) : (
                <TextArea
                  className="h-20"
                  spellCheck="false"
                  variant="secondary"
                  value={item.defaultValue}
                  onChange={e => onDefaultValueChange(e.target.value)}
                  placeholder={t('card.modals.arguments.enterDefaultValue', 'Enter default value...')}
                  fullWidth
                />
              )}
            </div>
          </div>
        </motion.div>
      );
  }
}
