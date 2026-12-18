'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const INVOKE = new Set(['init', 'state:save', 'roblox:info', 'apply', 'launch', 'undo', 'safe', 'check', 'asset:text', 'dialog:openText', 'dialog:openPath',
  'dialog:saveText', 'sys:clearCache', 'sys:restoreScreen', 'sys:displayInfo', 'sys:powerReset', 'mods:apply', 'mods:remove', 'open:external', 'i18n:load', 'log:get',
  'log:clear', 'report', 'clipboard:read', 'clipboard:write', 'game:pack', 'test:flag', 'flags:preview', 'flags:validate', 'state:reset', 'win:toggleDark']);
const ON = new Set(['log', 'session', 'status']);
contextBridge.exposeInMainWorld('api', {
  invoke: (ch, ...args) => (INVOKE.has(ch) ? ipcRenderer.invoke(ch, ...args) : Promise.reject(new Error('blocked channel'))),
  on: (ch, cb) => { if (ON.has(ch)) ipcRenderer.on(ch, (_e, ...a) => cb(...a)); }
});
