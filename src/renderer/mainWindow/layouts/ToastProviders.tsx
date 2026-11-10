import {
  cn,
  Toast,
  ToastContent,
  ToastContentValue,
  ToastDescription,
  ToastIndicator,
  ToastQueue,
  ToastTitle,
} from '@heroui/react';
import createToastFunction, {ToastFunction} from '@lynx_common/utils/toast';
import {useTranslation} from '@lynx_shared/localization';
import {memo} from 'react';
import {I18nProvider} from 'react-aria-components';

const bottomQueue = new ToastQueue({maxVisibleToasts: 3});
const topQueue = new ToastQueue({maxVisibleToasts: 3});

const topToast: ToastFunction = createToastFunction(topQueue);
const bottomToast: ToastFunction = createToastFunction(bottomQueue);

const ToastProviders = memo(() => {
  const {locale, direction} = useTranslation();

  return (
    <I18nProvider locale={locale}>
      <Toast.Provider width={480} placement="top" dir={direction} queue={topQueue}>
        {({toast: toastItem}) => {
          const content = toastItem.content as ToastContentValue;
          return (
            <Toast
              placement="top"
              dir={direction}
              toast={toastItem}
              variant={content.variant}
              className="border border-border notDraggable py-3.5 px-4.5">
              <ToastIndicator variant={content.variant} />
              <ToastContent className="min-w-0 flex-1 pe-2">
                {content.title ? <ToastTitle>{content.title}</ToastTitle> : null}
                {content.description ? <ToastDescription>{content.description}</ToastDescription> : null}
              </ToastContent>
              {content.actionProps ? (
                <Toast.ActionButton
                  {...content.actionProps}
                  className={cn('self-center shrink-0 ms-auto', content.actionProps.className)}
                />
              ) : null}
              <Toast.CloseButton className={'notDraggable'} />
            </Toast>
          );
        }}
      </Toast.Provider>
      <Toast.Provider width={480} dir={direction} queue={bottomQueue} placement="bottom end">
        {({toast: toastItem}) => {
          const content = toastItem.content as ToastContentValue;
          return (
            <Toast
              dir={direction}
              toast={toastItem}
              placement="bottom end"
              variant={content.variant}
              className="border border-border py-3.5 px-4.5">
              <ToastIndicator variant={content.variant} />
              <ToastContent className="min-w-0 flex-1 pe-2">
                {content.title ? <ToastTitle>{content.title}</ToastTitle> : null}
                {content.description ? <ToastDescription>{content.description}</ToastDescription> : null}
              </ToastContent>
              {content.actionProps ? (
                <Toast.ActionButton
                  {...content.actionProps}
                  className={cn('self-center shrink-0 ms-auto', content.actionProps.className)}
                />
              ) : null}
              <Toast.CloseButton />
            </Toast>
          );
        }}
      </Toast.Provider>
    </I18nProvider>
  );
});

export default ToastProviders;

export {bottomToast, topToast};
