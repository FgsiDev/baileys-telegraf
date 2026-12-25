// Adapter Telegraf — dipasang lewat opsi baru:
//   makeWASocket({ adapters: [telegraf] })
//   makeWASocket({ adapters: [telegraf({ token, ownerIds })] })
// Adapter lain (discord, dst) tinggal ikut bentuk yang sama:
// { name, apply(config) -> config }
export const telegraf = options => {
	if (options && typeof options === 'object' && !options.token && !options.ownerIds && !options.bot && !options.Telegraf) {
		// dipanggil tanpa opsi yang dikenal: perlakukan sebagai descriptor kosong
	}
	return {
		name: 'telegraf',
		platform: 'telegram',
		options: options || {},
		apply: config => ({ ...config, ...(options || {}), platform: 'telegram' })
	}
}
telegraf.adapterName = 'telegraf'
export default telegraf
