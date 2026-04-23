const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.join(__dirname, 'public');
const submissions = [];

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function estimateBatteryPlan({ monthlyBill, peakUsagePercent, backupHours, batteryPreference }) {
  const dailyCost = monthlyBill / 30;
  const averageKwhPerDay = dailyCost / 0.31;
  const peakKwh = averageKwhPerDay * (peakUsagePercent / 100);
  const targetBackupKwh = Math.max(2, (peakKwh / 24) * backupHours);
  const batterySizes = [5, 10, 13.5, 20, 27];
  const recommendedKwh = batterySizes.find((size) => size >= targetBackupKwh) || 27;
  const installRate = batteryPreference === 'premium' ? 900 : 700;
  const estimatedCost = Math.round(recommendedKwh * installRate + 1200);
  const annualArbitrageSavings = Math.round(recommendedKwh * 110);
  const annualSelfConsumptionSavings = Math.round(peakKwh * 365 * 0.22 * 0.35);
  const annualSavings = annualArbitrageSavings + annualSelfConsumptionSavings;
  const paybackYears = Number((estimatedCost / Math.max(annualSavings, 1)).toFixed(1));

  return { recommendedKwh, estimatedCost, annualSavings, paybackYears };
}

function serveStatic(reqPath, res) {
  const safePath = path.normalize(reqPath).replace(/^\/+/, '');
  let filePath = path.join(publicDir, safePath || 'index.html');

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(publicDir, 'index.html');
  }

  const ext = path.extname(filePath);
  const typeMap = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
  };

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500);
      res.end('Server error');
      return;
    }
    res.writeHead(200, { 'Content-Type': typeMap[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'POST' && parsed.pathname === '/api/calculate') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        req.destroy();
      }
    });

    req.on('end', () => {
      let data;
      try {
        data = JSON.parse(body || '{}');
      } catch {
        return json(res, 400, { error: 'Invalid JSON body.' });
      }

      const required = ['monthlyBill', 'peakUsagePercent', 'backupHours', 'batteryPreference', 'name', 'email', 'postcode'];
      const missing = required.some((field) => !data[field]);
      if (missing) {
        return json(res, 400, { error: 'Please complete all fields.' });
      }

      const result = estimateBatteryPlan({
        monthlyBill: Number(data.monthlyBill),
        peakUsagePercent: Number(data.peakUsagePercent),
        backupHours: Number(data.backupHours),
        batteryPreference: String(data.batteryPreference),
      });

      const record = {
        id: submissions.length + 1,
        createdAt: new Date().toISOString(),
        customer: { name: data.name, email: data.email, postcode: data.postcode },
        inputs: {
          monthlyBill: Number(data.monthlyBill),
          peakUsagePercent: Number(data.peakUsagePercent),
          backupHours: Number(data.backupHours),
          batteryPreference: data.batteryPreference,
        },
        result,
      };

      submissions.push(record);
      return json(res, 200, {
        message: 'Calculation complete.',
        reference: `IES-${String(record.id).padStart(5, '0')}`,
        result,
      });
    });
    return;
  }

  if (req.method === 'GET' && parsed.pathname === '/api/submissions') {
    return json(res, 200, { count: submissions.length, submissions });
  }

  serveStatic(parsed.pathname, res);
});

server.listen(PORT, () => {
  console.log(`Battery calculator replica listening on http://localhost:${PORT}`);
});
