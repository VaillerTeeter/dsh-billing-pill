/**
 * React and ReactDOM are supplied by DSH's browser module table through the
 * factory's `require`. The loader wrapper installs them here before returning
 * the plugin, so UI modules share the host runtime without bundling React.
 */
let react = null;
let reactDom = null;
let createElement = null;

export function configureRuntime(reactValue, reactDomValue) {
  if (!reactValue || typeof reactValue.createElement !== 'function') {
    throw new Error('Session billing client requires React');
  }
  if (!reactDomValue || typeof reactDomValue.createPortal !== 'function') {
    throw new Error('Session billing client requires ReactDOM');
  }
  const { createElement: createElementValue } = reactValue;
  react = reactValue;
  reactDom = reactDomValue;
  createElement = createElementValue;
}

export function getReact() {
  if (react === null) {
    throw new Error('Session billing client React runtime is not configured');
  }
  return react;
}

export function getReactDOM() {
  if (reactDom === null) {
    throw new Error('Session billing client ReactDOM runtime is not configured');
  }
  return reactDom;
}

export function h(...args) {
  if (createElement === null) {
    throw new Error('Session billing client React runtime is not configured');
  }
  return createElement(...args);
}

export function useCallback(...args) {
  return getReact().useCallback(...args);
}
export function useEffect(...args) {
  return getReact().useEffect(...args);
}
export function useId(...args) {
  return getReact().useId(...args);
}
export function useMemo(...args) {
  return getReact().useMemo(...args);
}
export function useRef(...args) {
  return getReact().useRef(...args);
}
export function useState(...args) {
  return getReact().useState(...args);
}
export function useSyncExternalStore(...args) {
  return getReact().useSyncExternalStore(...args);
}
