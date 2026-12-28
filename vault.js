'use strict';
const vault = (() => {
  const binary = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
  const aes = (key, env) => crypto.subtle.decrypt({name:'AES-GCM', iv:binary(env.iv)}, key, binary(env.ct));
  async function unlock(password, box) {
    if (box.n!==800000) throw Error('format');
    const input = new TextEncoder().encode(password.trim().replace(/[-\s]/g,'').toLowerCase());
    const base=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveKey']);
    input.fill(0);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:binary(box.s),iterations:box.n,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
    const bytes=await aes(key,box);
    try {return await crypto.subtle.importKey('pkcs8',bytes,{name:'RSA-OAEP',hash:'SHA-256'},false,['unwrapKey'])}
    finally {new Uint8Array(bytes).fill(0)}
  }
  async function read(privateKey, env) {
    const key=await crypto.subtle.unwrapKey('raw',binary(env.k),privateKey,{name:'RSA-OAEP'},{name:'AES-GCM'},false,['decrypt']);
    const bytes=await aes(key,env);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).json();
  }
  return {unlock,read};
})();
