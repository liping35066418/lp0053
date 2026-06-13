const express = require('express');
const path = require('path');

const app = express();
const PORT = 3713;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.listen(PORT, () => {
  console.log(`活动报名管理平台前端服务已启动: http://localhost:${PORT}`);
  console.log(`用户报名页: http://localhost:${PORT}/`);
  console.log(`管理后台: http://localhost:${PORT}/admin`);
});
