package painel.tablet;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Fala com o PC: primeiro pelo cabo; sem ele, pelo Wi-Fi de casa, só com o certificado que o cabo ensinou. */
class Caminho {
  static class Resposta { String tipo; Map<String, String> cabecalhos = new HashMap<>(); byte[] corpo; }
  private static final int TETO = 2 << 20;
  private final SharedPreferences g;
  private SSLSocketFactory fabrica;
  private String pinoDaFabrica;
  private long procurou = -60_000;

  Caminho(Context c) { g = guarda(c); }
  static SharedPreferences guarda(Context c) { return c.getSharedPreferences("pc", Context.MODE_PRIVATE); }

  Resposta pega(String rota) {
    try { return le((HttpURLConnection) new URL("http://127.0.0.1:4817" + rota).openConnection()); } catch (Exception e) { /* sem cabo */ }
    String chave = g.getString("chave", null), pino = g.getString("pino", null), ip = g.getString("ip", null);
    if (chave == null || pino == null || ip == null || !emCasa(ip)) return null;
    try { return wifi(ip, rota, chave, pino); } catch (Exception e) { /* PC fora ou com outro endereço */ }
    ip = procura(ip, pino);
    if (ip == null) return null;
    g.edit().putString("ip", ip).apply();
    try { return wifi(ip, rota, chave, pino); } catch (Exception e) { return null; }
  }

  private Resposta wifi(String ip, String rota, String chave, String pino) throws Exception {
    HttpsURLConnection h = (HttpsURLConnection) new URL("https://" + ip + ":" + g.getInt("porta", 4818) + rota).openConnection();
    h.setSSLSocketFactory(fabrica(pino)); // o certificado é conferido antes de a chave sair do tablet
    h.setHostnameVerifier((nome, s) -> true); // o endereço muda; quem identifica o PC é o certificado fixado
    h.setRequestProperty("Authorization", "Bearer " + chave);
    return le(h);
  }

  private static Resposta le(HttpURLConnection h) throws Exception {
    h.setConnectTimeout(1200); h.setReadTimeout(2500); h.setUseCaches(false); h.setInstanceFollowRedirects(false);
    if (h.getResponseCode() != 200) { h.disconnect(); throw new java.io.IOException("resposta"); }
    Resposta r = new Resposta();
    r.tipo = String.valueOf(h.getContentType()).split(";")[0];
    for (String n : new String[] {"Content-Security-Policy", "Cache-Control", "X-Content-Type-Options", "Referrer-Policy"}) if (h.getHeaderField(n) != null) r.cabecalhos.put(n, h.getHeaderField(n));
    try (InputStream e = h.getInputStream()) { r.corpo = e.readNBytes(TETO); }
    return r;
  }

  private synchronized SSLSocketFactory fabrica(String pino) throws Exception {
    if (pino.equals(pinoDaFabrica)) return fabrica;
    SSLContext c = SSLContext.getInstance("TLS");
    c.init(null, new TrustManager[] {new X509TrustManager() {
      @Override public void checkClientTrusted(X509Certificate[] x, String a) throws CertificateException { throw new CertificateException(); }
      @Override public void checkServerTrusted(X509Certificate[] x, String a) throws CertificateException {
        try { if (MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(x[0].getEncoded()), bytes(pino))) return; } catch (Exception e) { throw new CertificateException(e); }
        throw new CertificateException("certificado de outro computador");
      }
      @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }}, null);
    pinoDaFabrica = pino;
    return fabrica = c.getSocketFactory();
  }

  private static byte[] bytes(String hex) { byte[] b = new byte[hex.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(hex.substring(2 * i, 2 * i + 2), 16); return b; }
  private static String faixa(String ip) { return ip.substring(0, ip.lastIndexOf('.') + 1); }

  // Fora da rede de casa, nem tenta. shortcut: compara a faixa /24, rever se a rede de casa usar outra máscara.
  private static boolean emCasa(String ip) {
    try { for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) for (InetAddress a : Collections.list(n.getInetAddresses()))
      if (a instanceof Inet4Address && a.isSiteLocalAddress() && faixa(a.getHostAddress()).equals(faixa(ip))) return true; } catch (Exception e) { /* sem rede */ }
    return false;
  }

  // O PC mudou de endereço: bate na porta do painel em cada endereço da mesma faixa, no máximo uma vez por minuto.
  private synchronized String procura(String antigo, String pino) {
    if (SystemClock.elapsedRealtime() - procurou < 60_000) return null;
    SSLSocketFactory f; // pega antes: esta busca segura a trava que fabrica() também usa
    try { f = fabrica(pino); } catch (Exception e) { return null; }
    AtomicReference<String> achou = new AtomicReference<>();
    ExecutorService varios = Executors.newFixedThreadPool(48);
    int porta = g.getInt("porta", 4818);
    for (int i = 1; i < 255; i++) { String ip = faixa(antigo) + i;
      varios.execute(() -> { if (achou.get() != null) return;
        try (Socket s = new Socket()) { s.connect(new InetSocketAddress(ip, porta), 400); s.setSoTimeout(1500);
          try (SSLSocket t = (SSLSocket) f.createSocket(s, ip, porta, true)) { t.startHandshake(); achou.compareAndSet(null, ip); } } catch (Exception e) { /* não é o PC */ } }); }
    varios.shutdown();
    try { varios.awaitTermination(6, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    procurou = SystemClock.elapsedRealtime();
    return achou.get();
  }
}
