"use client";

import { useProgress } from "@react-three/drei";
import { useEffect, useState } from "react";

/**
 * The asset loaders' progress, read outside React's render. The loaders report while other
 * components are rendering (a texture starts loading as its component suspends), and a React
 * update from there is an error; so each report is passed on a moment later instead.
 */
export function useLoading() {
  const [state, setState] = useState(() => {
    const { progress, active } = useProgress.getState();
    return { progress, active };
  });
  useEffect(() => {
    let timer = 0;
    const unsubscribe = useProgress.subscribe(({ progress, active }) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setState({ progress, active }), 0);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);
  return state;
}
