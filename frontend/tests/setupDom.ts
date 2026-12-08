import { JSDOM } from "jsdom";
import React from "react";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/"
});

const win = dom.window;
const g = globalThis as Record<string, unknown>;

const assignProp = (key: string, value: unknown) => {
  Object.defineProperty(g, key, {
    value,
    configurable: true,
    writable: true
  });
};

assignProp("React", React);

assignProp("window", win);
assignProp("document", win.document);
assignProp("navigator", win.navigator);
assignProp("localStorage", win.localStorage);
assignProp("HTMLElement", win.HTMLElement);
assignProp("HTMLInputElement", win.HTMLInputElement);
assignProp("HTMLTextAreaElement", win.HTMLTextAreaElement);
assignProp("HTMLSelectElement", win.HTMLSelectElement);
assignProp("HTMLButtonElement", win.HTMLButtonElement);
assignProp("HTMLFormElement", win.HTMLFormElement);
assignProp("HTMLDialogElement", win.HTMLDialogElement);
assignProp("Element", win.Element);
assignProp("Node", win.Node);
assignProp("Event", win.Event);
assignProp("CustomEvent", win.CustomEvent);
assignProp("MouseEvent", win.MouseEvent);
assignProp("KeyboardEvent", win.KeyboardEvent);
assignProp("FocusEvent", win.FocusEvent);
assignProp("InputEvent", win.InputEvent);
assignProp("MutationObserver", win.MutationObserver);
assignProp("getComputedStyle", win.getComputedStyle.bind(win));

if (typeof g.PointerEvent === "undefined") {
  assignProp("PointerEvent", (win as unknown as { PointerEvent?: unknown }).PointerEvent ?? win.MouseEvent);
}

if (typeof win.matchMedia !== "function") {
  win.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  });
}

if (typeof g.ResizeObserver === "undefined") {
  assignProp(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
}

if (typeof g.requestAnimationFrame !== "function") {
  assignProp("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
  assignProp("cancelAnimationFrame", (id: number) => clearTimeout(id));
}

const dialogProto = win.HTMLDialogElement.prototype as HTMLDialogElement & {
  showModal?: () => void;
  close?: (returnValue?: string) => void;
};

if (typeof dialogProto.showModal !== "function") {
  dialogProto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
}

if (typeof dialogProto.close !== "function") {
  dialogProto.close = function close(this: HTMLDialogElement, returnValue?: string) {
    if (returnValue !== undefined) {
      this.returnValue = returnValue;
    }
    this.removeAttribute("open");
    this.dispatchEvent(new win.Event("close"));
  };
}
