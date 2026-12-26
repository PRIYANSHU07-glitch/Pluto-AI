const express = require('express');
const DEFAULTS = Object.freeze({lang:'auto',voice:'on',anim:'full',auto:'off',notify:'on',theme:'light',voiceName:'auto'});
const choices = {lang:['auto','en','hi'],voice:['on','off'],anim:['full','reduced'],auto:['on','off'],notify:['on','off'],theme:['light','dark']};
function valid(key, value) {
  return key === 'voiceName' ? typeof value === 'string' && value.length > 0 && value.length <= 512 :
    Object.hasOwn(choices,key) && choices[key].includes(value);
}
function readSettings(database, userId) {
  const row = database.prepare('SELECT preferences FROM user_settings WHERE user_id = ?').get(userId);
  const saved = row ? JSON.parse(row.preferences) : {};
  return {...DEFAULTS,...Object.fromEntries(Object.entries(saved).filter(([k,v])=>valid(k,v)))};
}
function createSettingsRouter(database) {
  const router = express.Router();
  router.use(express.json({limit:'8kb'}));
  router.use((_request,response,next)=>{response.set('Cache-Control','no-store');next();});
  router.get('/',(request,response)=>response.json({settings:readSettings(database,request.user.id)}));
  router.patch('/',(request,response)=>{
    // A tab opened under another account must reload before changing settings.
    if(request.get('X-Pluto-Account') !== String(request.user.id)) {
      return response.status(409).json({error:'Your account changed. Refresh Pluto before saving settings.'});
    }
    const patch = request.body;
    if(!patch || typeof patch !== 'object' || Array.isArray(patch) ||
       !Object.keys(patch).length || Object.entries(patch).some(([k,v])=>!valid(k,v))) {
      return response.status(400).json({error:'Choose valid settings and try again.'});
    }
    const settings = {...readSettings(database,request.user.id),...patch};
    database.prepare(`INSERT INTO user_settings (user_id,preferences) VALUES (?,?)
      ON CONFLICT(user_id) DO UPDATE SET preferences = excluded.preferences`).run(request.user.id,JSON.stringify(settings));
    return response.json({settings});
  });
  return router;
}
module.exports = {DEFAULTS, readSettings, createSettingsRouter};
