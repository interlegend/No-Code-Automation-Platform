const messages = document.querySelectorAll('[class*=message]');
const results = [];
messages.forEach((el, i) => {
  results.push({index: i, text: el.textContent.trim().slice(0, 500)});
});
results;