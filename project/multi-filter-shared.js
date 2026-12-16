// null means all options; [] intentionally means no options.
export function normalizeMultiSelection(value){
 if(value===null||value===undefined||value==='')return null;
 return [...new Set((Array.isArray(value)?value:[value]).filter(v=>typeof v==='string'))];
}
export function matchesMultiSelection(value,selection){
 const values=normalizeMultiSelection(selection);
 return values===null||values.includes(value);
}
