const paths={
scenery:'M2 19l6-10 4 6 4-8 6 12H2ZM10 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
level:"M2 12h5m10 0h5M12 4v3m0 10v3M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",bulb:"M9 18h6m-5 3h4M9 15c0-3-4-3-4-7a7 6 0 0 1 14 0c0 4-4 4-4 7Z",lock:"M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",timer:"M10 2h4m-2 6v5l3 2M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
shield:'M12 2 3.5 5.5V11Q4 18 12 22Q20 18 20.5 11V5.5ZM8.5 12l2.5 2.5 5-5',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.01',
settings:'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
grid:'M4 3H20Q21 3 21 4V20Q21 21 20 21H4Q3 21 3 20V4Q3 3 4 3M9 3v18m6 0V3M3 9h18m0 6H3',
expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
camera:'M3 6.5H7L9 4H15L17 6.5H21Q22 6.5 22 8V19Q22 20 21 20H3Q2 20 2 19V8Q2 6.5 3 6.5M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
image:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M3 17l5-5 4 4 4-5 5 6M11 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
reset:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
save:'M12 3V16m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3',
close:'M5 5l14 14M5 19 19 5',
flip:'M3 10a9 9 0 0 1 17-2M20 3v5h-5M21 14A9 9 0 0 1 4 16M4 21v-5h5',
spark:'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6',
arrow:'M21 12H3m8-8-8 8 8 8',check:'M4 12l5 5L20 6',
focus:'M3 9V5Q3 3 5 3H9M15 3H19Q21 3 21 5V9M21 15V19Q21 21 19 21H15M9 21H5Q3 21 3 19V15M8 12H16M12 8V16',
thirds:'M2 4h20v16H2zM9 4v16m6 0V4M2 9.4h20m0 5.2H2',
center:'M2 4h20v16H2zM12 4V9M12 15V20M2 12h7m6 0h7M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
golden:'M2 4h20v16H2zM14.4 4v16m0-9h7.6m-4 0v5h4M2 20Q2 4 14.4 4Q22 4 22 11Q22 16 18 16',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4'
}
function icon(el,name){el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>icon(el,el.dataset.i))
