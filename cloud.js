// Talks to the Apps Script backend and keeps the phone copy in sync with it.
const Cloud = (() => {
  const on = !!window.API_URL;

  async function call(action, body) {
    let res;
    try {
      // text/plain keeps this a "simple" request, which Apps Script accepts across origins.
      const reply = await fetch(window.API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, ...body })
      });
      res = await reply.json();
    } catch {
      throw Object.assign(new Error('No connection to the server.'), { code: 'offline' });
    }
    if (!res.ok) throw Object.assign(new Error(res.message), { code: res.error });
    return res;
  }

  const imageId = async src => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src)))]
    .map(b => b.toString(16).padStart(2, '0')).join('');

  // Pictures are uploaded once each; the planner file only refers to them.
  async function pack(data, auth, uploaded) {
    const doc = structuredClone(data);
    for (const goal of doc.goals) {
      for (let i = 0; i < goal.images.length; i++) {
        const src = goal.images[i], id = await imageId(src);
        if (!uploaded.includes(id)) {
          await call('putImage', { ...auth, id, data: src });
          uploaded.push(id);
        }
        goal.images[i] = 'img:' + id;
      }
    }
    return doc;
  }

  async function unpack(doc, auth, local) {
    const have = new Map();
    for (const goal of local.goals) for (const src of goal.images) have.set(await imageId(src), src);
    for (const goal of doc.goals || []) {
      const images = [];
      for (const ref of goal.images || []) {
        const id = String(ref).slice(4);
        images.push(have.get(id) || (await call('getImage', { ...auth, id })).data);
      }
      goal.images = images;
    }
    return doc;
  }

  return { on, call, pack, unpack };
})();
