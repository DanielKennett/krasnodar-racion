document.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget, status=document.querySelector('[role=status]');
  form.querySelector('button').disabled=true;
  try {
    const response=await fetch('/api/pair',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({pin:form.elements.pin.value.trim()})});
    const result=await response.json();
    if(!result.paired)throw Error(result.error);
    location.replace('/');
  } catch(error) {status.textContent=error.message;}
  finally {form.querySelector('button').disabled=false;}
});
