import {app,BrowserWindow,ipcMain} from 'electron'
import {createSdk} from './sdk'
import {testPage} from './print'
import path from 'node:path'
import {createService} from './service'
const launchMode=['direct','mock','xfs'].find(mode=>process.argv.includes('--'+mode))
  ?? (process.argv.includes('--verify-grg')?'direct':process.env.DEVICE_MODE)
let service=createService(launchMode??(app.isPackaged?'direct':'mock'))
app.whenReady().then(async()=>{
  const smoke=process.argv.includes('--smoke')
  const win=new BrowserWindow({show:!smoke,width:1140,height:820,minWidth:900,minHeight:680,autoHideMenuBar:true,
    webPreferences:{backgroundThrottling:!smoke,sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  const sdk=createSdk(()=>testPage(win))
  win.on('closed',sdk.dispose)
  win.webContents.on('did-start-loading',sdk.dispose)
  win.webContents.on('render-process-gone',sdk.dispose)
  ipcMain.handle('grg:release',()=>sdk.dispose())
  ipcMain.handle('grg:call',async(event,id,action,alias)=>{
    const start=Date.now()
    const meta={action,device:id,mode:service.mode}
    try{
      if(event.senderFrame!==win.webContents.mainFrame)throw Error('仅允许本地页面调用')
      if(alias!==undefined&&typeof alias!=='string')throw Error('逻辑名无效')
      if(service.mode==='mock'){
        if(!Number.isInteger(id)||id<0||id>4)throw Error('无效设备')
        if(action==='offline'||action==='restore'){
          const offline=action==='offline'
          await service.fault(id,offline)
          return {...meta,responded:true,data:{offline},elapsedMs:Date.now()-start}
        }
        if(action!==['read','read','scan','printTest','status'][id])throw Error('模拟环境不调用真实驱动')
        return {...meta,responded:true,data:await service.execute(id),elapsedMs:Date.now()-start}
      }
      const data=await sdk.call(id,action,alias)
      return {...meta,responded:true,data,elapsedMs:Date.now()-start}
    }catch(e){
      return {...meta,responded:false,error:e instanceof Error?e.message:String(e),elapsedMs:Date.now()-start}
    }
  })
  ipcMain.handle('snapshot',async(_,mode?:string)=>{
    if(mode!==undefined){sdk.dispose();service=createService(mode)}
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
      const selector=!launchMode?'#business-home':process.argv.includes('--verify-grg')?'[data-device][data-loaded=true]':'[data-device]'
      const count=await win.webContents.executeJavaScript('document.querySelectorAll('+JSON.stringify(selector)+').length')
      app.exit(count===(launchMode?5:1)?0:2)
    })
  }
  await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:launchMode?'test':'home'})
})
app.on('window-all-closed',()=>app.quit())

