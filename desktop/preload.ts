import {contextBridge,ipcRenderer} from 'electron'
import type {Terminal} from './service'
const api:Terminal={
  snapshot:()=>ipcRenderer.invoke('snapshot'),
  execute:id=>ipcRenderer.invoke('execute',id),
  methods:id=>ipcRenderer.invoke('methods',id),
  status:(id,name)=>ipcRenderer.invoke('status',id,name),
  fault:(id,value)=>ipcRenderer.invoke('fault',id,value)
}
contextBridge.exposeInMainWorld('terminal',{...api,ready:()=>ipcRenderer.send('ready')})
