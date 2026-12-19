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

// The sandboxed preload only imports Electron at runtime.
export type GrgResponse={
  device:number; action:string; mode:string; elapsedMs:number
} & ({responded:true;data:any}|{responded:false;error:string})
function method(id:number,action:string){
  return (logicalName?:string):Promise<GrgResponse>=>ipcRenderer.invoke('grg:call',id,action,logicalName)
}
function common(id:number){
  return {
    offline:method(id,'offline'),restore:method(id,'restore'),
    inspect:method(id,'inspect'),open:method(id,'open'),close:method(id,'close'),
    version:method(id,'version'),status:method(id,'status'),
    xfsStatus:method(id,'xfsStatus'),capabilities:method(id,'capabilities')
  }
}
const grg={
  idCard:{...common(0),read:method(0,'read')},
  icCard:{...common(1),read:method(1,'read')},
  scanner:{...common(2),scan:method(2,'scan')},
  printer:{...common(3),printTest:method(3,'printTest')},
  sensors:common(4),
  release:()=>ipcRenderer.invoke('grg:release')
}
export type GrgApi=typeof grg
declare global {interface Window {grg:GrgApi}}
contextBridge.exposeInMainWorld('grg',grg)
