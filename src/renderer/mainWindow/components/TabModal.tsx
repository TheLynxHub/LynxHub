import {Modal, ModalBackdropProps, ModalContainerProps} from '@heroui/react';
import {MouseEvent, ReactNode, useCallback, useLayoutEffect, useRef, useState} from 'react';
import {UNSAFE_PortalProvider} from 'react-aria';

import {useCurrentTabId} from '../layouts/tabs/TabContext';
import {useIsActiveTab} from '../layouts/tabs/utils';

type Props = {
  children: ReactNode;
  isOpen: boolean;
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
  size?: ModalContainerProps['size'];
  isDismissable?: boolean;
  backdropVariant?: ModalBackdropProps['variant'];
  dialogClassName?: string;
  containerClassName?: string;
  isKeyboardDismissDisabled?: boolean;
  tabId?: string;
};

export default function TabModal({
  isOpen,
  onOpenChange,
  children,
  size = 'cover',
  isDismissable = true,
  backdropVariant,
  dialogClassName,
  containerClassName,
  isKeyboardDismissDisabled,
  tabId: explicitTabId,
}: Props) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const contextTabId = useCurrentTabId();
  const [domTabId, setDomTabId] = useState<string | undefined>(undefined);

  useLayoutEffect(() => {
    if (anchorRef.current) {
      const wrapper = anchorRef.current.closest<HTMLElement>('[id$="_wrapper"]');
      if (wrapper?.id) {
        setDomTabId(wrapper.id.replace(/_wrapper$/, ''));
      }
    }
  }, []);

  const resolvedTabId = explicitTabId ?? contextTabId ?? domTabId;
  const isTabActive = useIsActiveTab(resolvedTabId ?? '');
  const isActiveTab = !resolvedTabId || isTabActive;
  // Unmount when closed in a hidden tab so display:none cannot freeze React Aria's exit animation.
  const shouldRenderModal = isOpen || isActiveTab;

  const getContainer = useCallback(() => {
    if (resolvedTabId) {
      const el = document.getElementById(`${resolvedTabId}_wrapper`);
      if (el) return el;
    }
    if (anchorRef.current) {
      const wrapper = anchorRef.current.closest<HTMLElement>('[id$="_wrapper"]');
      if (wrapper) return wrapper;
    }
    return document.body;
  }, [resolvedTabId]);

  const mouseDownTargetRef = useRef<EventTarget | null>(null);

  const handleBackdropMouseDown = useCallback((e: MouseEvent<HTMLElement>) => {
    mouseDownTargetRef.current = e.target;
  }, []);

  const handleBackdropClick = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      const mouseDownTarget = mouseDownTargetRef.current;
      mouseDownTargetRef.current = null;

      if (
        isDismissable &&
        mouseDownTarget instanceof HTMLElement &&
        mouseDownTarget.closest('.modal__backdrop, .modal__container') &&
        !mouseDownTarget.closest('.modal__dialog') &&
        e.target instanceof HTMLElement &&
        e.target.closest('.modal__backdrop, .modal__container') &&
        !e.target.closest('.modal__dialog')
      ) {
        onOpenChange?.(false);
      }
    },
    [isDismissable, onOpenChange],
  );

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {shouldRenderModal && (
        <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
          <UNSAFE_PortalProvider getContainer={getContainer}>
            <Modal.Backdrop
              className={
                'h-full pointer-events-auto data-[exiting=true]:pointer-events-none ' +
                'data-[exiting=true]:**:pointer-events-none'
              }
              isDismissable={false}
              variant={backdropVariant}
              onClick={handleBackdropClick}
              onMouseDown={handleBackdropMouseDown}
              isKeyboardDismissDisabled={isKeyboardDismissDisabled}>
              <Modal.Container size={size} scroll="inside" className={`h-full max-h-full ${containerClassName}`}>
                <Modal.Dialog className={size === 'cover' ? `h-full max-h-full ${dialogClassName}` : dialogClassName}>
                  <UNSAFE_PortalProvider getContainer={() => document.body}>{children}</UNSAFE_PortalProvider>
                </Modal.Dialog>
              </Modal.Container>
            </Modal.Backdrop>
          </UNSAFE_PortalProvider>
        </Modal>
      )}
    </>
  );
}
