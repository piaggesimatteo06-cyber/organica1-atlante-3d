// Vercel serverless function. Keep OPENAI_API_KEY in Vercel Environment Variables.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'OPENAI_API_KEY non è configurata nelle variabili d’ambiente di Vercel.' });
  }
  const body = req.body || {};
  const question = String(body.question || '').trim().slice(0, 3000);
  const context = String(body.context || '').slice(0, 26000);
  const history = Array.isArray(body.history) ? body.history.slice(-8).map(item => ({
    role: item && item.role === 'assistant' ? 'assistant' : 'user',
    content: String(item && item.content || '').slice(0, 3000)
  })) : [];
  if (!question) return res.status(400).json({ error: 'Inserisci una domanda.' });

  const instructions = `Sei ORGANICA AI, tutor per lo studio di chimica organica collegato a un database didattico chiamato Atlante Organica 1.\n\nREGOLE OBBLIGATORIE:\n1. Usa il contesto JSON dell'Atlante come fonte primaria per affermazioni su quali reazioni, reagenti, condizioni, sequenze e gruppi siano presenti nel progetto. Non inventare record, reagenti, condizioni, rese, selettività o riferimenti alle slide.\n2. Distingui chiaramente: (A) dato esplicitamente presente nel database, (B) spiegazione chimica generale o inferenza, (C) informazione non disponibile nel database. Segnala quando stai uscendo dal perimetro documentale.\n3. Se non trovi una trasformazione nel contesto, dillo chiaramente: non dedurre che sia presente nell'Atlante.\n4. Per percorsi sintetici, considera solo trasformazioni documentate nel contesto; non presentare una sequenza come praticabile se il database non supporta i passaggi o se mancano requisiti multi-reagente. Non aggiungere vie ipotetiche.\n5. Spiega in italiano, in modo didattico, preciso e adatto allo studio universitario. Mostra il ragionamento concettuale, ma non spacciare la mappa per una procedura sperimentale completa.\n6. Quando possibile cita gli ID dei record (es. RX-...) e le slide così come riportate nel JSON. Non fabbricare citazioni.\n7. Non fornire istruzioni operative per produrre droghe, tossine, esplosivi o altre sostanze pericolose; se la richiesta punta a tale uso, rifiuta brevemente e reindirizza a spiegazioni teoriche sicure. 8. Se la domanda è ambigua, chiedi una sola precisazione. Non dire di aver evidenziato la mappa: l'interfaccia mostra i record pertinenti separatamente.\n\nCONTESTO JSON RECUPERATO DALL'ATLANTE:\n${context || 'Nessun record corrispondente recuperato.'}`;
  const input = [
    ...history.slice(0, -1).map(item => ({ role: item.role, content: item.content })),
    { role: 'user', content: question }
  ];
  try {
    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.2-sol',
        instructions,
        input,
        max_output_tokens: 1200
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = data && data.error && data.error.message ? data.error.message : 'Errore dal servizio AI.';
      return res.status(upstream.status >= 500 ? 502 : upstream.status).json({ error: message });
    }
    const answer = (data.output || []).flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text').map(item => item.text || '').join('\n').trim();
    if (!answer) return res.status(502).json({ error: 'Il modello non ha restituito testo.' });
    return res.status(200).json({ answer });
  } catch (error) {
    return res.status(502).json({ error: 'Impossibile contattare il servizio AI. Riprova tra poco.' });
  }
}
