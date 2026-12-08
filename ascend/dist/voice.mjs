// Voice typing for long answers, using the browser's own speech recognition
// (Chrome, Edge and Safari). Where it isn't available no button is shown.
const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
export const voiceSupported=!!Recognition;
let current=null;
export function stopVoice(){current?.stop();}

const MIC='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';

// Returns a button that dictates into `field`, or null if unsupported.
export function micButton(field,{onError,className='mic-button'}={}){
 if(!Recognition||!field)return null;
 const button=document.createElement('button');
 button.type='button';button.className=className;button.innerHTML=MIC;
 const idle=()=>{button.classList.remove('is-listening');button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Speak instead of typing');button.title='Speak instead of typing';};
 idle();
 let rec=null;
 button.onclick=()=>{
  if(rec){rec.stop();return;}
  stopVoice();
  const base=field.value,gap=base&&!/\s$/.test(base)?' ':'';
  const limit=field.maxLength>0?field.maxLength:Infinity;
  rec=new Recognition();rec.lang=navigator.language||'en-US';rec.interimResults=true;rec.continuous=true;
  rec.onresult=e=>{let heard='';for(const result of e.results)heard+=result[0].transcript;field.value=(base+gap+heard.trimStart()).slice(0,limit);field.dispatchEvent(new Event('input',{bubbles:true}));};
  rec.onerror=e=>{if(e.error==='aborted')return;onError?.(e.error==='not-allowed'||e.error==='service-not-allowed'?'Microphone access is blocked. Allow it in your browser’s site settings to speak your answer.':e.error==='no-speech'?'Didn’t catch that. Try again a little closer to the mic.':e.error==='network'?'Voice typing needs an internet connection.':'Voice typing stopped. You can try again or type instead.');};
  rec.onend=()=>{rec=null;if(current?.button===button)current=null;idle();field.dispatchEvent(new Event('change',{bubbles:true}));};
  try{rec.start();}catch{rec=null;onError?.('Voice typing couldn’t start. Try again.');return;}
  current={button,stop:()=>rec?.stop()};
  button.classList.add('is-listening');button.setAttribute('aria-pressed','true');button.setAttribute('aria-label','Stop listening');button.title='Stop listening';
  field.focus({preventScroll:true});
 };
 return button;
}
