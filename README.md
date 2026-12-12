# JD Studio 285

Browser-based digital audio workstation. **Pre-launch:** this repository does not yet ship the studio UI or grant access to any provider.

## Release sequence

1. **Import and reproducibility.** Identify the authoritative Studio 285 source, import a reviewed snapshot without private user assets or secrets, pin dependencies and run clean builds on pull requests. Preserve existing project formats or document migration and rollback.
2. **Local-first studio alpha.** Decode an authorised audio file in the browser; play, arrange and trim clips against stable transport; edit patterns and MIDI; control volume, pan, mute and solo; apply built-in EQ, compression, delay and reverb; save and reopen the project; bounce the mix to WAV. Test with synthetic or properly licensed fixtures. No microphone access or outbound file transfers without an explicit user action.
3. **Sample workflow.** One-shots, short loops and sound effects only. Support rights-cleared WAV import first, preserve source and attribution, and test BPM/key alignment. Suno Sounds via an authorised personal MCP client can supply suitable files if the account has access. Public in-app generation stays disabled pending provider permission, account-level authorization, quotas, rights checks and end-to-end testing. Do not call full-song generation.
4. **Accounts and cloud projects.** Isolate Firebase access to each authenticated owner. Test login, project creation, reload, two-user isolation, backup/restore and export before beta. Keep audio local or use explicitly approved private object storage; never store user audio in public assets.
5. **Preview and beta.** GitHub Actions must build and run audio, application and access tests. Deploy the reviewed artifact to Cloudflare preview, verify custom-domain TLS and rollback, then test on Chrome/Edge desktop and Safari/iOS. Windows native VST plugins are not browser plugins: use built-in Web Audio/AudioWorklet effects first, then evaluate WebAssembly plug-ins and, separately, an opt-in desktop bridge for native VST3.
6. **Public launch.** Require tested WAV export, reliable save/reopen, supported-browser documentation, privacy and rights disclosures, quotas, recovery and no unverified provider or latency claims. Promote the reviewed release to `285.jamaldrenthe.com`. Launch with file import and native browser DSP if direct Suno integration is not approved.

The target is a deep production workflow inspired by desktop DAWs, not a claim of full FL Studio feature parity.
