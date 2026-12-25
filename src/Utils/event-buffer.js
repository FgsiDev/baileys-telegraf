// makeEventBuffer — conn.ev sama kayak Baileys: on/off/emit/process,
// nama event sama: connection.update, messages.upsert, messages.update,
// messages.reaction, messages.delete, chats.upsert/update/delete,
// contacts.upsert/update, groups.upsert/update, group.join-request,
// presence.update, creds.update, blocklist.set/update, labels.*,
// newsletter.reaction/view.
export const makeEventBuffer = () => {
	const handlers = new Map()
	const ev = {
		on(event, handler) {
			if (!handlers.has(event)) handlers.set(event, new Set())
			handlers.get(event).add(handler)
			return () => ev.off(event, handler)
		},
		once(event, handler) {
			const wrap = data => { ev.off(event, wrap); handler(data) }
			return ev.on(event, wrap)
		},
		off(event, handler) {
			handlers.get(event)?.delete(handler)
		},
		emit(event, data) {
			for (const h of [...(handlers.get(event) || [])]) {
				try {
					const r = h(data)
					if (r?.catch) r.catch(e => console.error(`[ev:${event}]`, e))
				} catch (e) {
					console.error(`[ev:${event}]`, e)
				}
			}
			return true
		},
		// Baileys: ev.process(async events => { if (events['messages.upsert']) ... })
		process(handler) {
			const events = [
				'connection.update', 'creds.update', 'messages.upsert', 'messages.update',
				'messages.reaction', 'messages.delete', 'messages.media-update',
				'chats.upsert', 'chats.update', 'chats.delete',
				'contacts.upsert', 'contacts.update', 'groups.upsert', 'groups.update', 'group-participants.update',
				'group.join-request', 'presence.update', 'blocklist.set', 'blocklist.update',
				'labels.edit', 'labels.association', 'newsletter.reaction', 'newsletter.view'
			]
			const offs = events.map(event => ev.on(event, data => handler({ [event]: data })))
			return () => offs.forEach(off => off())
		},
		createBufferedFunction(fn) {
			return fn
		},
		flush() {},
		isBuffering() {
			return false
		}
	}
	return ev
}
