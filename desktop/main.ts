import {app,BrowserWindow,ipcMain} from 'electron'
import path from 'node:path'
import {createService} from './service'
const service=createService(process.argv.includes('--xfs')?'xfs':process.argv.includes('--direct')?'direct':process.argv.includes('--mock')?'mock':process.env.DEVICE_MODE??(app.isPackaged?'direct':'mock'))
app.whenReady().then(async()=>{
  const smoke=process.argv.includes('--smoke')
  const win=new BrowserWindow({show:!smoke,width:1140,height:820,minWidth:900,minHeight:680,autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  ipcMain.handle('snapshot',()=>service.snapshot())
  ipcMain.handle('execute',(_,id)=>service.execute(id))
  ipcMain.handle('methods',(_,id)=>service.methods(id))
  ipcMain.handle('status',(_,id,name)=>service.status(id,name))
  ipcMain.handle('fault',(_,id,value)=>service.fault(id,value))
  if(smoke){
    setTimeout(()=>app.exit(1),55000)
    ipcMain.once('ready',async()=>{const count=await win.webContents.executeJavaScript("document.querySelectorAll('article details').length");app.exit(process.argv.includes('--verify-grg')&&count!==5?2:0)})
  }
  await win.loadFile(path.join(__dirname,'../dist/index.html'))
})
app.on('window-all-closed',()=>app.quit())

