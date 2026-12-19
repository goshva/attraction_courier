const paths={
grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
board:'M3 4h18v16H3z M9 4v16 M15 4v16 M6 8v4 M12 8v7 M18 8v2',
cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4 M17 3v4 M3 10h18 M8 14h1 M12 14h1 M16 14h1 M8 17h1 M12 17h1',
meg:'M3 9h5l12-5v16L8 15H3z M8 9v6 M5 15l2 6h4l-2-6',
plus:'M12 5v14 M5 12h14',down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
wallet:'M20 8V5H5a2 2 0 0 0 0 4h16v11H5q-2 0-2-2V7 M21 12h-5a2 2 0 0 0 0 4h5',
people:'M4 20v-2q0-4 4-4h4q4 0 4 4v2 M6 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M17 4q5 3 0 7 M18 14q4 1 3 6',
user:'M3 20v-2q0-4 4-4h5q4 0 4 4v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M16 10l2 2 4-5',
trend:'M3 17l7-7 4 4 7-8 M15 6h6v6',
clock:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2',
search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M15 15l6 6',
close:'M6 6l12 12M18 6 6 18',pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0q0 5-8 13 M9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
check:'M4 12l5 5L20 6',cycle:'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5M20 14a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
menu:'M3 6h18M3 12h18M3 18h18',link:'M6 18 18 6M7 6h11v11',folder:'M3 5h7l2 3h9v12H3z'
}
export const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
