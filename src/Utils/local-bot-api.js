// Local Bot API Server otomatis — mode config ke-3:
//   makeWASocket({ token, apiId, apiHash })
// Binary telegram-bot-api di-download sendiri (sekali, ./bin) lalu
// dijalankan --local sebelum bot connect, apiRoot otomatis
// http://localhost:8081. Limit download file naik dari 20MB
// (api.telegram.org) jadi tanpa limit, upload sampai 2000MB.
// Mode lain: token saja = resmi; token + apiRoot = server lokal
// yang sudah jalan sendiri.
import { spawn, execFile } from 'child_process'
import { createWriteStream, existsSync } from 'fs'
import { mkdir, chmod, readdir, stat, unlink } from 'fs/promises'
import { pipeline } from 'stream/promises'
import path from 'path'

const BIN_DIR = path.resolve('bin')
const BIN_PATH = path.join(BIN_DIR, 'telegram-bot-api')
const DATA_DIR = path.resolve('tg-data')

// Bersih-bersih file media lama di tg-data (file download bot
// disimpan server lokal di disk, tidak hilang sendiri). Cuma
// subfolder media yang disentuh, database server di root tg-data
// tidak pernah dihapus.
const MEDIA_DIRS = new Set([
	'documents', 'photos', 'videos', 'audio', 'voice', 'stickers',
	'animations', 'video_notes', 'temp'
])
const cleanupOldFiles = async (maxAgeMs = 24 * 60 * 60 * 1000) => {
	const now = Date.now()
	const walk = async (dir, inMedia) => {
		let entries
		try {
			entries = await readdir(dir, { withFileTypes: true })
		} catch {
			return
		}
		for (const e of entries) {
			const full = path.join(dir, e.name)
			if (e.isDirectory()) await walk(full, inMedia || MEDIA_DIRS.has(e.name))
			else if (inMedia) {
				try {
					const st = await stat(full)
					if (now - st.mtimeMs > maxAgeMs) await unlink(full)
				} catch {}
			}
		}
	}
	await walk(DATA_DIR, false)
}

const portUp = async port => {
	try {
		await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) })
		return true
	} catch {
		return false
	}
}

const downloadBinary = async () => {
	const arch = process.arch === 'arm64' ? 'arm64' : 'amd64'
	const api = 'https://api.github.com/repos/SwissCore92/telegram-bot-api-bin/releases/latest'
	const rel = await (await fetch(api)).json()
	const asset = (rel.assets || []).find(a => a.name.endsWith(`linux-${arch}.tar.gz`))
	if (!asset) throw new Error(`binary telegram-bot-api linux-${arch} tidak ada`)
	await mkdir(BIN_DIR, { recursive: true })
	const tgz = path.join(BIN_DIR, asset.name)
	const res = await fetch(asset.browser_download_url)
	if (!res.ok) throw new Error(`download telegram-bot-api gagal: HTTP ${res.status}`)
	await pipeline(res.body, createWriteStream(tgz))
	await new Promise((resolve, reject) =>
		execFile('tar', ['-xzf', tgz, '-C', BIN_DIR], e => (e ? reject(e) : resolve()))
	)
	if (!existsSync(BIN_PATH)) {
		const found = await new Promise(resolve =>
			execFile('find', [BIN_DIR, '-name', 'telegram-bot-api', '-type', 'f'], (e, out) =>
				resolve(e ? '' : out.trim().split('\n')[0])
			)
		)
		if (!found) throw new Error('binary telegram-bot-api tidak ketemu habis extract')
		await new Promise((resolve, reject) =>
			execFile('cp', [found, BIN_PATH], e => (e ? reject(e) : resolve()))
		)
	}
	await chmod(BIN_PATH, 0o755)
}

// Pastikan Local Bot API Server jalan di port apiRoot.
// Balikin apiRoot yang dipakai (default http://localhost:8081).
// fileMaxAgeDays: umur maksimal file media di tg-data (hari),
// default 1. Isi 0 = bersih-bersih otomatis mati.
export const ensureLocalBotApi = async ({ apiRoot, apiId, apiHash, fileMaxAgeDays }) => {
	const maxAgeMs =
		fileMaxAgeDays === undefined || fileMaxAgeDays === null || fileMaxAgeDays === ''
			? 24 * 60 * 60 * 1000
			: Number(fileMaxAgeDays) * 24 * 60 * 60 * 1000
	const root = apiRoot || 'http://localhost:8081'
	let url
	try {
		url = new URL(root)
	} catch {
		return root
	}
	if (!['localhost', '127.0.0.1'].includes(url.hostname) || !apiId || !apiHash) return root
	const port = Number(url.port || 8081)
	const start = async () => {
		if (!existsSync(BIN_PATH)) await downloadBinary()
		await mkdir(DATA_DIR, { recursive: true })
		const child = spawn(
			BIN_PATH,
			[
				`--api-id=${apiId}`,
				`--api-hash=${apiHash}`,
				'--local',
				`--http-port=${port}`,
				'--http-ip-address=127.0.0.1',
				`--dir=${DATA_DIR}`
			],
			{ detached: true, stdio: 'ignore' }
		)
		child.unref()
		for (let i = 0; i < 30; i++) {
			if (await portUp(port)) return true
			await new Promise(r => setTimeout(r, 500))
		}
		return false
	}
	if (!(await portUp(port)) && !(await start()))
		throw new Error('Local Bot API Server tidak naik dalam 15 detik, cek apiId/apiHash')
	// Watchdog: cek tiap 30 detik, server mati dihidupin lagi
	// otomatis tanpa restart bot. unref biar tidak nahan proses.
	if (!ensureLocalBotApi.watchdog) {
		let ticks = 0
		ensureLocalBotApi.watchdog = setInterval(async () => {
			try {
				if (!(await portUp(port))) await start()
				// Bersih-bersih file media >1 hari, cek tiap ~1 jam.
				if (++ticks % 120 === 0 && maxAgeMs > 0) await cleanupOldFiles(maxAgeMs)
			} catch {}
		}, 30_000)
		if (maxAgeMs > 0) cleanupOldFiles(maxAgeMs).catch(() => {})
		ensureLocalBotApi.watchdog.unref?.()
	}
	return root
}
