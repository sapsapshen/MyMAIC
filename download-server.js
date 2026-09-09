const http = require('http');
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'public', 'downloads', 'mymaic-latest.tar.gz');
const port = 9998;

http.createServer((req, res) => {
  if (req.url === '/mymaic-latest.tar.gz') {
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      return res.end('File not found');
    }
    const stat = fs.statSync(file);
    res.writeHead(200, {
      'Content-Type': 'application/gzip',
      'Content-Disposition': 'attachment; filename="mymaic-latest.tar.gz"',
      'Content-Length': stat.size,
    });
    fs.createReadStream(file).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found. Use /mymaic-latest.tar.gz');
  }
}).listen(port, '0.0.0.0', () => {
  console.log(`Download server running on port ${port}`);
  console.log(`File: ${file}`);
  console.log(`URL: http://120.53.222.178:${port}/mymaic-latest.tar.gz`);
});
