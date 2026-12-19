import {contextBridge,ipcRenderer} from 'electron'
import type {Terminal} from './service'
const api:Terminal={
  printTest:()=>ipcRenderer.invoke('printTest'),
  snapshot:(mode?:string)=>ipcRenderer.invoke('snapshot',mode),
  execute:id=>ipcRenderer.invoke('execute',id),
  methods:id=>ipcRenderer.invoke('methods',id),
  status:(id,name,op)=>ipcRenderer.invoke('status',id,name,op),
  fault:(id,value)=>ipcRenderer.invoke('fault',id,value)
}
contextBridge.exposeInMainWorld('terminal',{...api,ready:()=>ipcRenderer.send('ready')})
