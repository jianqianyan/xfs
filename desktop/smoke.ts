import type {WebContents} from 'electron'

// Only invoked by the hidden --smoke --navigation test.
export async function checkNavigation(web:WebContents){
  await web.executeJavaScript(`(async()=>{
    const wait=async test=>{
      for(let i=0;i<400;i++){
        if(test())return
        await new Promise(resolve=>setTimeout(resolve,50))
      }
      throw Error('Navigation timeout')
    }
    const el=selector=>document.querySelector(selector)
    const click=selector=>el(selector).click()
    if(!el('#business-home')||el('article'))throw Error('Unexpected startup page')
    click('nav button:last-child')
    await wait(()=>el('article')&&!el('.modes button').disabled)
    for(const [index,selector] of [[3,'article button.primary'],[2,'article select'],[1,'article details']]){
      click('.modes button:nth-child('+index+')')
      await wait(()=>el('.modes button:nth-child('+index+')').getAttribute('aria-pressed')==='true' && document.querySelectorAll(selector).length===5&&!el('.modes button').disabled)
      if(index===2&&document.querySelectorAll('article .found button').length!==13)throw Error('Missing XFS actions')
      if(index===1){
        click('.tools button.primary')
        await wait(()=>document.querySelectorAll('article .method-result').length>=19&&document.querySelectorAll('article .method-group').length===5&&!el('.modes button').disabled)
      }
      if(index===3){
        click('article button.primary')
        await wait(()=>el('pre').textContent.includes('MOCK-ID-001'))
      }
    }
    click('nav button:first-child')
    await wait(()=>el('#business-home')&&!el('article'))
  })()`)
}
