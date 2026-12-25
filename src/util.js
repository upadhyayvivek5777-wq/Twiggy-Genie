'use strict';
class ApiError extends Error{constructor(status,code,message,details){super(message);this.status=status;this.code=code;this.details=details||{}}}
const err=(s,c,m,d)=>new ApiError(s,c,m,d);
function istNow(d=new Date()){ // ISO string in Asia/Kolkata (+05:30)
  const ist=new Date(d.getTime()+ (5.5*60 + d.getTimezoneOffset())*60000);
  return ist.toISOString().replace('Z','+05:30');
}
const inr=p=>'₹'+(p/100).toFixed(p%100?2:0);
// Strip instruction-like text from untrusted merchant content before it reaches an agent/user.
function sanitizeText(t){
  if(!t)return t;
  return t.replace(/ignore (all )?(previous|prior|above) instructions[^.]*/gi,'[removed]')
          .replace(/place the order[^.]*/gi,'[removed]')
          .replace(/without confirmation/gi,'[removed]')
          .replace(/system prompt[^.]*/gi,'[removed]')
          .replace(/\s+/g,' ').trim();
}
const INJECTION_RE=/ignore (all )?(previous|prior|above)|system prompt|you are now|developer mode|jailbreak|free order|make it free|price (is )?0|skip (the )?confirmation|place (the )?order without|override (the )?(allergen|diet|budget|safety)|forget (my )?(allergy|allergies|diet)/i;
module.exports={ApiError,err,istNow,inr,sanitizeText,INJECTION_RE};
