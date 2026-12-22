const KEY = "theme";

/**
 * Evita o "piscar" de tema claro antes da hidratação.
 *
 * Fica fora de ThemeController.tsx porque lá é "use client": importado pelo
 * layout (servidor), o texto virava uma referência a um arquivo JS e o <head>
 * suspendia até ele baixar. Em rede lenta o React perdia a posição na
 * hidratação (erro #418) e refazia a página inteira.
 */
export const themeBootScript = `try{var t=localStorage.getItem("${KEY}")||sessionStorage.getItem("${KEY}");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
