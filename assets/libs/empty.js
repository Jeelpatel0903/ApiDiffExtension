// empty.js — chalk stub for jsondiffpatch browser UMD
// jsondiffpatch's slim UMD depends on chalk (empty in browser context)
(function (global, factory) {
  typeof exports === 'object' && typeof module !== 'undefined' ? factory(exports) :
  typeof define === 'function' && define.amd ? define(['exports'], factory) :
  (global = typeof globalThis !== 'undefined' ? globalThis : global || self, factory(global.chalk = {}));
})(this, (function (exports) { 'use strict'; /* empty chalk stub */ }));
