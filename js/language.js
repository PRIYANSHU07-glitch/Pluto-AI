/* language.js — Hindi/English detection. Replace detect() with Gemini later. */
(P=>{P.lang={
 detect:t=>/[\u0900-\u097F]/.test(t)?'hi':'en',
 name:c=>c==='hi'?'Hindi':'English',
 bcp:c=>c==='hi'?'hi-IN':'en-IN',
 pick(t){const s=P.set().lang;return s==='auto'?this.detect(t):s} /* user language -> same-language reply unless overridden */
}})(window.PLUTO);