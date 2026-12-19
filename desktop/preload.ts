import type {Kind,Locations} from './paths'
import {contextBridge,ipcRenderer} from 'electron'
import type {DeviceApi,GrgApi} from './devices'

// Keep the sandboxed preload self-contained. The main process validates every call.
function device(id:number):DeviceApi{
  return {
    inspect:()=>ipcRenderer.invoke('grg:call',id,'inspect'),
    open:()=>ipcRenderer.invoke('grg:call',id,'open'),
    version:()=>ipcRenderer.invoke('grg:call',id,'version'),
    status:()=>ipcRenderer.invoke('grg:call',id,'status'),
    close:()=>ipcRenderer.invoke('grg:call',id,'close')
  }
}
const grg:GrgApi={
  idCard:{
    ...device(0),
    iInit:()=>ipcRenderer.invoke('grg:call',0,'iInit'),
    iReadTrack:()=>ipcRenderer.invoke('grg:call',0,'iReadTrack')
  },
  icCard:device(1),scanner:device(2),printer:device(3),sensors:device(4),
  release:()=>ipcRenderer.invoke('grg:release')
}
declare global {interface Window {grg:GrgApi;terminal:{ready():void;paths(kind?:Kind,action?:'choose'|'reset'):Promise<Locations|null>}}}
contextBridge.exposeInMainWorld('grg',grg)
contextBridge.exposeInMainWorld('terminal',{ready:()=>ipcRenderer.send('ready'),paths:(kind?:Kind,action?:string)=>ipcRenderer.invoke('grg:paths',kind,action)})
