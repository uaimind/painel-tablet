package painel.tablet;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** Recebe do PC, pelo adb, a identidade dele e um código de uso único; troca o código pela chave, pelo cabo. */
public class Parear extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    String codigo = i.getStringExtra("codigo"), pino = i.getStringExtra("pino");
    if (codigo == null || pino == null || !pino.matches("[0-9a-f]{64}")) return;
    PendingResult fim = goAsync();
    new Thread(() -> {
      try {
        HttpURLConnection h = (HttpURLConnection) new URL("http://127.0.0.1:4817/parear").openConnection();
        h.setConnectTimeout(3000); h.setReadTimeout(3000); h.setRequestProperty("x-codigo", codigo);
        try (InputStream e = h.getInputStream()) {
          JSONObject j = new JSONObject(new String(e.readNBytes(4096), "UTF-8"));
          Caminho.guarda(c).edit().putString("pino", pino).putString("chave", j.getString("chave")).putString("ip", j.isNull("ip") ? null : j.getString("ip")).putInt("porta", j.getInt("porta")).commit();
        }
      } catch (Exception e) { // sem pareamento novo, vale o anterior
      } finally { fim.finish(); }
    }).start();
  }
}
