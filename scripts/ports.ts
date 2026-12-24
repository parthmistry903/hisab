/** Several copies of the repository can run at the same time. One whose folder ends in _B or _C uses other ports, so nothing ever meets. */
const more = { _B: 10, _C: 20 }[process.cwd().slice(-2)] ?? 0;
export const PORTS = { page: 5200 + more, api: 8801 + more, testPage: 5201 + more, testApi: 8802 + more, shots: 5202 + more, server: 8804 + more } as const;
