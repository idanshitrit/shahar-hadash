function amazonPartUrl(code,description=''){
  const part=String(code??'').trim();
  if(!part)return '';
  const brand=String(description).match(/\b(HP|Canon|Lexmark|Fujitsu)\b/i)?.[1]??'';
  return 'https://www.amazon.com/s?k='+encodeURIComponent([brand,part].filter(Boolean).join(' '));
}
