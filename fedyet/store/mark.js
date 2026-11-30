// Ring + paw mark in a 108 box (same geometry as the launcher icon).
module.exports = (id, paw = '#F4F8FF') => `
<svg viewBox="0 0 108 108" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
 <defs>
  <linearGradient id="r${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5BB0FF"/><stop offset="1" stop-color="#6EE7B7"/></linearGradient>
  <filter id="g${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
 </defs>
 <circle cx="54" cy="54" r="24" fill="none" stroke="url(#r${id})" stroke-width="6" filter="url(#g${id})" opacity=".85"/>
 <circle cx="54" cy="54" r="24" fill="none" stroke="url(#r${id})" stroke-width="5.5"/>
 <g transform="translate(54 54.5) scale(1.45) translate(-12 -12)" fill="${paw}">
  <path d="M12,13c-2.8,0 -5,2.6 -5,4.5c0,1.4 1.2,2 2.5,2c1,0 1.6,-0.5 2.5,-0.5s1.5,0.5 2.5,0.5c1.3,0 2.5,-0.6 2.5,-2c0,-1.9 -2.2,-4.5 -5,-4.5z"/>
  <ellipse cx="6.6" cy="11" rx="1.7" ry="2.1"/><ellipse cx="17.4" cy="11" rx="1.7" ry="2.1"/>
  <ellipse cx="10.1" cy="6.5" rx="1.7" ry="2.1"/><ellipse cx="13.9" cy="6.5" rx="1.7" ry="2.1"/>
 </g>
</svg>`;
