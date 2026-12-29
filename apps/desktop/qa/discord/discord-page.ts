export const DISCORD_PAGE = `<!doctype html>
<html lang="sk">
  <head>
    <title>Discord QA</title>
    <style>
      html, body { height: 100%; margin: 0; }
      body {
        box-sizing: border-box;
        border: 6px solid #e0218a;
        background: #2b2d31;
        color: #ffffff;
        font: 16px sans-serif;
        display: grid;
        place-content: center;
        text-align: center;
      }
      a { color: #8ab4ff; }
    </style>
  </head>
  <body>
    <h1>Lokálna náhrada Discordu</h1>
    <p id="path"></p>
    <p id="size"></p>
    <a id="outside" href="https://odkaz.example.test/stranka" target="_blank">Odkaz von</a>
    <script>
      const show = () => {
        document.getElementById('path').textContent = location.pathname;
        document.getElementById('size').textContent = innerWidth + ' x ' + innerHeight;
      };
      addEventListener('resize', show);
      show();
    </script>
  </body>
</html>`;
