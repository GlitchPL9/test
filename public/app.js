const form = document.getElementById('calculator-form');
const resultCard = document.getElementById('result-card');

const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const data = Object.fromEntries(new FormData(form).entries());

  const response = await fetch('/api/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  const payload = await response.json();

  if (!response.ok) {
    alert(payload.error || 'Could not run calculation.');
    return;
  }

  document.getElementById('reference').textContent = `Reference: ${payload.reference}`;
  document.getElementById('recommendedKwh').textContent = `${payload.result.recommendedKwh} kWh`;
  document.getElementById('estimatedCost').textContent = money.format(payload.result.estimatedCost);
  document.getElementById('annualSavings').textContent = money.format(payload.result.annualSavings);
  document.getElementById('paybackYears').textContent = `${payload.result.paybackYears} years`;

  resultCard.classList.remove('hidden');
  resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
