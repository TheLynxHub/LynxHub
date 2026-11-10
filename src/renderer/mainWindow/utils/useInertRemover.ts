import {useEffect, useRef} from 'react';

export default function useInertRemover() {
  const observerRef = useRef<MutationObserver | null>(null);

  useEffect(() => {
    return () => {
      if (observerRef.current) observerRef.current.disconnect();
    };
  }, []);

  return (node: HTMLDivElement | null) => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }

    if (node) {
      if (node.hasAttribute('inert')) node.removeAttribute('inert');
      if (node.hasAttribute('aria-hidden')) node.removeAttribute('aria-hidden');

      const observer = new MutationObserver(mutations => {
        mutations.forEach(record => {
          if (record.type === 'attributes') {
            const changedAttrName = record.attributeName;
            if (node && changedAttrName === 'inert') node.removeAttribute('inert');
            if (node && changedAttrName === 'aria-hidden') node.removeAttribute('aria-hidden');
          }
        });
      });

      observer.observe(node, {attributes: true});
      observerRef.current = observer;
    }
  };
}
