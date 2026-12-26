package painel.tablet;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.util.Map;

/** Uma tela só: o painel que o PC serve pelo cabo. */
public class Painel extends Activity {
  private static final String CASA = "http://127.0.0.1:4817/";
  private final Handler relogio = new Handler(Looper.getMainLooper());
  private final Runnable tenta = this::tenta;
  private Caminho caminho;
  private FrameLayout tela;
  private View semConexao;
  private WebView web;
  private boolean falhou, frente;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    caminho = new Caminho(this);
    tela = new FrameLayout(this);
    semConexao = semConexao();
    tela.addView(semConexao);
    setContentView(tela);
    abre();
  }

  private static boolean nosso(Uri u) { return "http".equals(u.getScheme()) && "127.0.0.1".equals(u.getHost()) && u.getPort() == 4817; }

  private void tenta() { if (web != null) web.loadUrl(CASA); }

  private void abre() {
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.fundo));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.setVisibility(View.INVISIBLE);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); // o painel é uma página com script; não há ponte para o app
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setGeolocationEnabled(false);
    s.setTextZoom(100); // o painel já calcula o tamanho pela tela; assim fica igual ao conferido no Chrome
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return !nosso(r.getUrl()); }
      @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
        if ("data".equals(r.getUrl().getScheme())) return null;
        // A página nunca toca a rede: o app busca por ela, pelo cabo ou pelo Wi-Fi.
        String rota = r.getUrl().getPath();
        Caminho.Resposta p = nosso(r.getUrl()) && "GET".equals(r.getMethod()) ? caminho.pega(rota) : null;
        if (p == null) { if (!"/estado".equals(rota)) runOnUiThread(() -> falha(r)); return new WebResourceResponse("text/plain", "utf-8", 502, "Sem resposta", Map.of(), new ByteArrayInputStream(new byte[0])); }
        return new WebResourceResponse(p.tipo, "utf-8", 200, "OK", p.cabecalhos, new ByteArrayInputStream(p.corpo));
      }
      @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError e) { falha(r); }
      @Override public void onReceivedHttpError(WebView w, WebResourceRequest r, WebResourceResponse e) { falha(r); }
      @Override public void onPageFinished(WebView w, String url) {
        if (w != web) return;
        if (falhou) { falhou = false; relogio.removeCallbacks(tenta); if (frente) relogio.postDelayed(tenta, 3000); }
        else { web.setVisibility(View.VISIBLE); semConexao.setVisibility(View.GONE); }
      }
      // O Android pode encerrar a página para liberar memória: monta outra em vez de fechar o app.
      @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
        tela.removeView(w); w.destroy(); if (w == web) { avisa(); abre(); } return true;
      }
    });
    tela.addView(web);
    web.loadUrl(CASA);
  }

  // Leitura de dados que falha é avisada pelo próprio painel; aqui só o que impede a página de abrir.
  private void falha(WebResourceRequest r) { if ("/estado".equals(r.getUrl().getPath())) return; falhou = true; avisa(); }
  private void avisa() { if (web != null) web.setVisibility(View.INVISIBLE); semConexao.setVisibility(View.VISIBLE); }

  private View semConexao() {
    LinearLayout c = new LinearLayout(this);
    c.setOrientation(LinearLayout.VERTICAL);
    c.setGravity(Gravity.CENTER);
    c.setBackgroundColor(getColor(R.color.fundo));
    float dp = getResources().getDisplayMetrics().density;
    ImageView logo = new ImageView(this);
    logo.setImageResource(R.drawable.logo);
    logo.setContentDescription(getString(R.string.nome));
    c.addView(logo, new LinearLayout.LayoutParams((int) (200 * dp), (int) (125 * dp)));
    c.addView(texto("Sem conexão com o PC", 40, true, (int) (32 * dp)));
    c.addView(texto("Confira se o PC está acordado e se o painel foi aberto pelo ligar.cmd.\nSem o cabo, o tablet precisa estar no Wi-Fi de casa.", 22, false, (int) (16 * dp)));
    c.addView(texto("Tentando de novo sozinho.", 22, false, (int) (24 * dp)));
    return c;
  }

  private TextView texto(String t, int sp, boolean forte, int acima) {
    TextView v = new TextView(this);
    v.setText(t);
    v.setTextSize(sp);
    v.setTextColor(forte ? Color.rgb(245, 245, 245) : Color.rgb(156, 176, 181));
    v.setTypeface(Typeface.create("sans-serif", forte ? Typeface.BOLD : Typeface.NORMAL));
    v.setGravity(Gravity.CENTER);
    v.setPadding(0, acima, 0, 0);
    return v;
  }

  @Override public void onWindowFocusChanged(boolean foco) {
    super.onWindowFocusChanged(foco);
    if (!foco) return;
    WindowInsetsController i = getWindow().getInsetsController();
    i.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    i.hide(WindowInsets.Type.systemBars());
  }

  // Voltar fecha a mensagem aberta; sem mensagem, sai para o app anterior.
  @Override public void onBackPressed() {
    web.evaluateJavascript("(()=>{const c=document.querySelector('dialog[open]');if(c)c.close();return !!c})()", v -> { if (!"true".equals(v)) moveTaskToBack(true); });
  }

  @Override protected void onResume() {
    super.onResume();
    frente = true;
    web.onResume();
    if (semConexao.getVisibility() == View.VISIBLE) { relogio.removeCallbacks(tenta); relogio.post(tenta); }
  }

  @Override protected void onPause() { frente = false; relogio.removeCallbacks(tenta); web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { relogio.removeCallbacks(tenta); tela.removeAllViews(); web.destroy(); web = null; super.onDestroy(); }
}
