import {app,BrowserWindow,ipcMain} from 'electron'
import {testPage} from './print'
import path from 'node:path'
import {createService} from './service'
const launchMode=['direct','mock','xfs'].find(mode=>process.argv.includes('--'+mode))
  ?? (process.argv.includes('--verify-grg')?'direct':process.env.DEVICE_MODE)
let service=createService(launchMode??(app.isPackaged?'direct':'mock'))
app.whenReady().then(async()=>{
  const smoke=process.argv.includes('--smoke')
  const win=new BrowserWindow({show:!smoke,width:1140,height:820,minWidth:900,minHeight:680,autoHideMenuBar:true,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  ipcMain.handle('snapshot',async(_,mode?:string)=>{
    if(mode!==undefined) service=createService(mode)
    return service.snapshot()
  })
  let printing=false
  ipcMain.handle('printTest',async(event)=>{
    if(event.sender!==win.webContents||printing||service.mode==='mock')throw Error('无法启动系统打印')
    printing=true
    try{return await testPage(win)}finally{printing=false}
  })
  ipcMain.handle('execute',(_,id)=>service.execute(id))
  ipcMain.handle('methods',(_,id)=>service.methods(id))
  ipcMain.handle('status',(_,id,name,op)=>service.status(id,name,op))
  ipcMain.handle('fault',(_,id,value)=>service.fault(id,value))
  if(smoke){
    setTimeout(()=>app.exit(1),55000)
    ipcMain.once('ready',async()=>{
      if(process.argv.includes('--navigation')){
        try{
          const {checkNavigation}=await import('./smoke')
          await checkNavigation(win.webContents)
          app.exit(0)
        }catch(error){console.error(error);app.exit(3)}
        return
      }
      const selector=!launchMode?'#business-home':process.argv.includes('--verify-grg')?'article details':'article'
      const count=await win.webContents.executeJavaScript('document.querySelectorAll('+JSON.stringify(selector)+').length')
      app.exit(count===(launchMode?5:1)?0:2)
    })
  }
  await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:launchMode?'test':'home'})
})
app.on('window-all-closed',()=>app.quit())

