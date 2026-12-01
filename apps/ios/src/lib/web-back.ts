import { type RefObject, useCallback, useEffect, useRef } from "react";
import { BackHandler } from "react-native";
import type WebView from "react-native-webview";
import type { WebViewNavigation } from "react-native-webview/lib/WebViewTypes";

/**
 * Android's Back in a full-screen web view (the Kids and Music apps): an open
 * dialog closes (the Music app's Now playing listens for Escape), else the
 * page goes back in its history; with nothing to go back to, Back leaves the
 * app as usual. Pass the result to the WebView's onNavigationStateChange.
 */
export function useWebViewBack(web: RefObject<WebView | null>) {
  const canGoBack = useRef(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current) return false;
      web.current?.injectJavaScript(
        `(function(){var d=document.querySelector('[role="dialog"][aria-modal="true"]');if(d){window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));}else{history.back();}})();true;`,
      );
      return true;
    });
    return () => sub.remove();
  }, [web]);
  return useCallback((nav: WebViewNavigation) => {
    canGoBack.current = nav.canGoBack;
  }, []);
}
