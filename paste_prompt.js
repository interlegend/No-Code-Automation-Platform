navigator.clipboard.readText().then(text => {
  document.getElementById('prompt-textarea').value = text;
});
'pasted';