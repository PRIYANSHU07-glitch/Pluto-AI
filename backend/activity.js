const express = require('express');
function createActivityRouter(database) {
  const router = express.Router();
  router.get('/',(request,response)=>{
    response.set('Cache-Control','no-store');
    if(request.get('X-Pluto-Account')!==String(request.user.id)) {
      return response.status(409).json({error:'Your account changed. Refresh Pluto to view its activity.'});
    }
    const activities=database.prepare(`SELECT id,event_type AS type,title,detail,
      scheduled_for AS scheduledFor,created_at AS t FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 200`).all(request.user.id);
    return response.json({activities});
  });
  return router;
}
module.exports = {createActivityRouter};
