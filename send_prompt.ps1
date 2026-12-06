$prompt = Get-Content 'C:\Users\sakth\OneDrive\Desktop\No-Code-Automation-Platform\chatgpt_prompt.txt' -Raw
$js = "document.getElementById('prompt-textarea').value = `"$prompt`"; 'filled'"
agent-browser eval $js