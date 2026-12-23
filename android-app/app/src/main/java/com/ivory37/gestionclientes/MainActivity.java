package com.ivory37.gestionclientes;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.Gravity;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;
import java.util.ArrayList;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public final class MainActivity extends Activity {
    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String LOCAL_PREFIX = "/assets/";
    private static final String LOCAL_URL = "https://" + LOCAL_HOST + LOCAL_PREFIX + "index.html";
    private static final String HOSTED_HOST = "ivory37goku.github.io";
    private static final String HOSTED_PREFIX = "/gestion-clientes/";
    private static final String GRAFCAN_EMBED_HOST = "visor-incrustable.devops.grafcan.es";
    private static final String HOSTED_URL = "https://" + HOSTED_HOST + HOSTED_PREFIX;
    private static final String CHANNEL_ID = ReminderReceiver.CHANNEL;
    private static final String BRIDGE_PREFS = "gestion_clientes_android_bridge";
    private static final String STORAGE_SHADOW_KEY = "web_storage_shadow_v1";
    private static final int REQUEST_PICK_FILE = 4101;
    private static final int REQUEST_SAVE_FILE = 4102;
    private static final int REQUEST_POST_NOTIFICATIONS = 4103;
    private static final int REQUEST_LOCATION = 4104;
    private static final int REQUEST_CAPTURE_PHOTO = 4105;
    private static final int MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024;

    private WebView webView;
    private GeolocationPermissions.Callback locationCallback;
    private String locationOrigin;
    private View loadingOverlay;
    private ValueCallback<Uri[]> fileChooserCallback;
    private File cameraPhoto;
    private Uri cameraPhotoUri;
    private byte[] pendingSaveBytes;
    private String pendingSaveName;
    private String pendingSaveMime;
    private String pendingSaveRequestId;
    private boolean hostedBootstrapped;
    private boolean hostedFallbackActive;
    private boolean loadingHosted;
    private boolean showingLocalFailure;
    private boolean capturingLegacyStorage;
    private String pendingSharedText;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        window.setStatusBarColor(Color.rgb(11, 16, 21));
        window.setNavigationBarColor(Color.rgb(11, 16, 21));

        int background = Color.rgb(11, 16, 21);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(background);

        WebView.setWebContentsDebuggingEnabled(true);
        webView = new WebView(this);
        webView.setBackgroundColor(background);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        LinearLayout loading = new LinearLayout(this);
        loading.setOrientation(LinearLayout.VERTICAL);
        loading.setGravity(Gravity.CENTER);
        loading.setBackgroundColor(background);
        ProgressBar progress = new ProgressBar(this);
        int spinnerSize = Math.round(48 * getResources().getDisplayMetrics().density);
        loading.addView(progress, new LinearLayout.LayoutParams(spinnerSize, spinnerSize));
        TextView loadingText = new TextView(this);
        loadingText.setText("Cargando Gestión Clientes…");
        loadingText.setTextColor(Color.WHITE);
        loadingText.setTextSize(18);
        loadingText.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams textParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        textParams.topMargin = Math.round(20 * getResources().getDisplayMetrics().density);
        loading.addView(loadingText, textParams);
        root.addView(loading, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        loadingOverlay = loading;

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(LOCAL_HOST)
                .addPathHandler(LOCAL_PREFIX, new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                Uri uri = Uri.parse(url);
                if (isLocalPage(uri) && !hostedBootstrapped && !capturingLegacyStorage) {
                    captureLocalStorageAndOpenHosted(view);
                    return;
                }
                if (isHostedApp(uri)) {
                    loadingHosted = false;
                    view.clearHistory();
                } else if (isLocalPage(uri) && hostedFallbackActive) {
                    view.clearHistory();
                }
                if (loadingOverlay != null) loadingOverlay.setVisibility(View.GONE);
                openReminderScreen();
                deliverSharedText(getIntent());
                refreshWhatsApp();
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!request.isForMainFrame() && GRAFCAN_EMBED_HOST.equalsIgnoreCase(uri.getHost())) {
                    return new android.webkit.WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                return assetLoader.shouldInterceptRequest(uri);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (!request.isForMainFrame()) return;
                Uri uri = request.getUrl();
                if (isHostedApp(uri)) {
                    android.util.Log.w("GestionClientes", "No se pudo cargar la app web; se abre la copia local.");
                    fallbackToBundledApp(view);
                } else {
                    android.util.Log.e("GestionClientes", "No se pudieron cargar los archivos locales: " + error.getDescription());
                    fallbackToBundledApp(view);
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, android.webkit.WebResourceResponse errorResponse) {
                if (request.isForMainFrame() && isHostedApp(request.getUrl()) && errorResponse.getStatusCode() >= 400) {
                    fallbackToBundledApp(view);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isLocalAsset(uri) || isHostedApp(uri)) return false;
                openExternal(uri);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!isLocationOrigin(origin) || locationCallback != null) {
                    callback.invoke(origin, false, false);
                    return;
                }
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                locationOrigin = origin;
                locationCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, REQUEST_LOCATION);
            }

            @Override
            public void onGeolocationPermissionsHidePrompt() {
                locationCallback = null;
                locationOrigin = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileChooserCallback != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                fileChooserCallback = callback;
                boolean imageCapture = params.isCaptureEnabled();
                if (imageCapture) {
                    imageCapture = false;
                    for (String type : params.getAcceptTypes()) {
                        if (type.startsWith("image/")) { imageCapture = true; break; }
                    }
                }
                boolean cameraRequested = android.os.SystemClock.elapsedRealtime() - cameraRequestedAt < 3000L;
                cameraRequestedAt = -10000L;
                if (imageCapture || cameraRequested) {
                    openCamera();
                    return true;
                }
                try {
                    Intent intent = params.createIntent();
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(intent, REQUEST_PICK_FILE);
                    return true;
                } catch (ActivityNotFoundException error) {
                    finishFileChooser(null);
                    Toast.makeText(MainActivity.this, "No hay selector de archivos disponible.", Toast.LENGTH_LONG).show();
                    return true;
                }
            }
        });

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        setContentView(root);
        createNotificationChannel();
        WhatsAppNotifications.watch(() -> runOnUiThread(this::refreshWhatsApp));
        if (getResources().getBoolean(R.bool.local_only)) {
            // Copia de prueba: usa sus propios archivos y no la app publicada.
            hostedBootstrapped = true;
            hostedFallbackActive = true;
            webView.loadUrl(LOCAL_URL);
            return;
        }
        hostedBootstrapped = getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE).getBoolean("hosted_bootstrapped", false);
        if (hostedBootstrapped) {
            loadingHosted = true;
            webView.loadUrl(HOSTED_URL);
        } else {
            webView.loadUrl(LOCAL_URL);
        }
    }

    private boolean isLocalAsset(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && LOCAL_HOST.equalsIgnoreCase(uri.getHost())
                && uri.getPath() != null
                && uri.getPath().startsWith(LOCAL_PREFIX);
    }

    private boolean isLocalPage(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && LOCAL_HOST.equalsIgnoreCase(uri.getHost())
                && (uri.getPath() == null || uri.getPath().equals(LOCAL_PREFIX) || uri.getPath().equals(LOCAL_PREFIX + "index.html"));
    }

    private boolean isHostedApp(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && HOSTED_HOST.equalsIgnoreCase(uri.getHost())
                && uri.getPath() != null
                && uri.getPath().startsWith(HOSTED_PREFIX);
    }

    private void beginHostedApp(WebView view) {
        hostedBootstrapped = true;
        hostedFallbackActive = false;
        loadingHosted = true;
        getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE).edit().putBoolean("hosted_bootstrapped", true).apply();
        view.loadUrl(HOSTED_URL);
    }

    private void fallbackToBundledApp(WebView view) {
        if (!hostedFallbackActive) {
            hostedFallbackActive = true;
            loadingHosted = false;
            showingLocalFailure = false;
            view.loadUrl(LOCAL_URL + "?nativeRestore=1");
            return;
        }
        if (showingLocalFailure) return;
        showingLocalFailure = true;
        String errorPage = "<!doctype html><html lang='es'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Error de carga</title>"
                + "<body style='margin:0;background:#0b1015;color:#f4f7fb;font:16px sans-serif;padding:32px'><h1>No se pudo abrir Gestión Clientes</h1>"
                + "<p>No se pudo cargar la app publicada ni los archivos locales. Tus datos guardados se conservan.</p>"
                + "<button onclick='location.reload()' style='padding:12px 18px;border:0;border-radius:10px;background:#a6d94a;font-weight:bold'>Reintentar</button></body></html>";
        view.loadDataWithBaseURL("https://" + LOCAL_HOST + "/", errorPage, "text/html", "UTF-8", null);
    }

    private void captureLocalStorageAndOpenHosted(WebView view) {
        capturingLegacyStorage = true;
        String captureScript = "(function(){try{var s={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k)s[k]=localStorage.getItem(k)}AndroidBridge.saveLocalStorage(JSON.stringify(s));return true}catch(e){return false}})()";
        view.evaluateJavascript(captureScript, result -> {
            capturingLegacyStorage = false;
            beginHostedApp(view);
        });
    }

    private void openExternal(Uri uri) {
        String scheme = uri.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "No hay navegador disponible para abrir ese enlace.", Toast.LENGTH_LONG).show();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notification_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription(getString(R.string.notification_channel_description));
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    private boolean notificationsEnabled() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        return Build.VERSION.SDK_INT < 33
                || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private String notificationState() {
        if (notificationsEnabled()) return "Activados";
        SharedPreferences prefs = getSharedPreferences("android_bridge", MODE_PRIVATE);
        return prefs.getBoolean("notification_requested", false) ? "Bloqueados" : "Sin activar";
    }

    private void refreshNotificationLabel() {
        if (webView == null) return;
        webView.evaluateJavascript(
                "if(window.__ivoryAndroidRefreshNotifications){window.__ivoryAndroidRefreshNotifications();}",
                null
        );
    }

    private void refreshWhatsApp() {
        if (webView == null) return;
        webView.evaluateJavascript("typeof window.__gcWhatsAppRefresh === 'function' && window.__gcWhatsAppRefresh()", null);
    }

    private void openWhatsAppAccess() {
        Intent list = new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                                new android.content.ComponentName(this, WhatsAppNotifications.class).flattenToString()));
            } else startActivity(list);
        } catch (ActivityNotFoundException error) {
            try { startActivity(list); }
            catch (ActivityNotFoundException missing) {
                Toast.makeText(this, "Busca «Acceso a notificaciones» en Ajustes de Android.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void showNativeNotification(String title, String body) {
        if (!notificationsEnabled()) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title == null || title.trim().isEmpty() ? getString(R.string.app_name) : title)
                .setContentText(body == null ? "" : body)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true);
        manager.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
    }

    private String safeFileName(String name) {
        String safe = name == null ? "archivo" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safe.isEmpty() || safe.equals(".") || safe.equals("..")) safe = "archivo";
        return safe.length() > 120 ? safe.substring(0, 120) : safe;
    }

    private String safeMimeType(String mime) {
        if (mime == null) return "application/octet-stream";
        String type = mime.split(";", 2)[0].trim().toLowerCase();
        return type.matches("[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+") ? type : "application/octet-stream";
    }

    private void promptForSave(byte[] bytes, String fileName, String mimeType, String requestId) {
        pendingSaveBytes = bytes;
        pendingSaveName = safeFileName(fileName);
        pendingSaveMime = safeMimeType(mimeType);
        pendingSaveRequestId = requestId;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(pendingSaveMime);
        intent.putExtra(Intent.EXTRA_TITLE, pendingSaveName);
        try {
            startActivityForResult(intent, REQUEST_SAVE_FILE);
        } catch (ActivityNotFoundException error) {
            pendingSaveBytes = null;
            notifySaveResult(false);
            Toast.makeText(this, "No se pudo abrir el selector para guardar.", Toast.LENGTH_LONG).show();
        }
    }

    private void notifySaveResult(boolean saved) {
        final String requestId = pendingSaveRequestId;
        pendingSaveRequestId = null;
        if (requestId == null || webView == null) return;
        String safeId = requestId.replaceAll("[^0-9]", "");
        String script = "if(window.__gestionClientesNativeSaveResult){window.__gestionClientesNativeSaveResult('" + safeId + "'," + (saved ? "true" : "false") + ");}";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    private volatile long cameraRequestedAt = -10000L;

    private void openCamera() {
        try {
            File directory = new File(getCacheDir(), "camera-photos");
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("No se pudo crear la carpeta de fotos");
            File[] previous = directory.listFiles();
            long cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L;
            if (previous != null) {
                for (File file : previous) if (file.lastModified() < cutoff) file.delete();
            }
            cameraPhoto = File.createTempFile("captura-", ".jpg", directory);
            cameraPhotoUri = FileProvider.getUriForFile(this, getPackageName() + ".shared-pdf", cameraPhoto);
            Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            capture.putExtra(MediaStore.EXTRA_OUTPUT, cameraPhotoUri);
            capture.setClipData(ClipData.newRawUri("Foto", cameraPhotoUri));
            capture.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(capture, REQUEST_CAPTURE_PHOTO);
        } catch (ActivityNotFoundException | IllegalArgumentException | SecurityException | IOException error) {
            finishCamera(false);
            Toast.makeText(this, "No se pudo abrir la cámara. Puedes adjuntar una foto con Seleccionar archivo.", Toast.LENGTH_LONG).show();
        }
    }

    private void finishFileChooser(Uri[] results) {
        ValueCallback<Uri[]> callback = fileChooserCallback;
        fileChooserCallback = null;
        if (callback != null) callback.onReceiveValue(results);
    }

    private void finishCamera(boolean captured) {
        if (cameraPhotoUri != null) {
            revokeUriPermission(cameraPhotoUri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        }
        Uri[] results = captured && cameraPhotoUri != null && cameraPhoto != null && cameraPhoto.length() > 0
                ? new Uri[]{cameraPhotoUri} : null;
        if (results == null && cameraPhoto != null) cameraPhoto.delete();
        cameraPhoto = null;
        cameraPhotoUri = null;
        finishFileChooser(results);
        if (captured && results == null) Toast.makeText(this, "La cámara no guardó la foto. Vuelve a intentarlo.", Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_CAPTURE_PHOTO) {
            finishCamera(resultCode == RESULT_OK);
            return;
        }
        if (requestCode == REQUEST_PICK_FILE) {
            finishFileChooser(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            return;
        }
        if (requestCode == REQUEST_SAVE_FILE) {
            byte[] bytes = pendingSaveBytes;
            pendingSaveBytes = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || bytes == null) {
                notifySaveResult(false);
                return;
            }
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IllegalStateException("No se pudo abrir el archivo");
                out.write(bytes);
                notifySaveResult(true);
                Toast.makeText(this, "Archivo guardado.", Toast.LENGTH_SHORT).show();
            } catch (Exception error) {
                notifySaveResult(false);
                Toast.makeText(this, "No se pudo guardar el archivo.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLocationOrigin(String origin) {
        String current = webView == null ? null : webView.getUrl();
        if (current == null) return false;
        Uri page = Uri.parse(current);
        return (isLocalPage(page) && ("https://" + LOCAL_HOST).equals(origin))
                || (isHostedApp(page) && ("https://" + HOSTED_HOST).equals(origin));
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_LOCATION && locationCallback != null) {
            GeolocationPermissions.Callback callback = locationCallback;
            String origin = locationOrigin;
            locationCallback = null;
            locationOrigin = null;
            callback.invoke(origin, isLocationOrigin(origin) && hasLocationPermission(), false);
        }
        if (requestCode == REQUEST_POST_NOTIFICATIONS) {
            getSharedPreferences("android_bridge", MODE_PRIVATE).edit().putBoolean("notification_requested", true).apply();
            Toast.makeText(this, notificationsEnabled() ? "Recordatorios activados." : "Permiso de notificaciones denegado.", Toast.LENGTH_LONG).show();
            refreshNotificationLabel();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        deliverSharedText(intent);
        openReminderScreen();
    }

    private void deliverSharedText(Intent intent) {
        if (intent == null || !(Intent.ACTION_SEND.equals(intent.getAction()) || Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction()))) return;
        if (pendingSharedText == null) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text == null || text.trim().isEmpty()) {
                Uri sharedFile = null;
                if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                    ArrayList<Uri> sharedFiles = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                    if (sharedFiles != null && sharedFiles.size() > 1) {
                        Toast.makeText(this, "Comparte un solo chat cada vez.", Toast.LENGTH_LONG).show();
                        intent.setAction(Intent.ACTION_MAIN);
                        return;
                    }
                    if (sharedFiles != null && !sharedFiles.isEmpty()) sharedFile = sharedFiles.get(0);
                } else {
                    sharedFile = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                }
                if (sharedFile == null && intent.getClipData() != null && intent.getClipData().getItemCount() > 0) {
                    sharedFile = intent.getClipData().getItemAt(0).getUri();
                }
                if (sharedFile != null) {
                    try {
                        text = readSharedChat(sharedFile);
                    } catch (IOException error) {
                        Toast.makeText(this, "No se pudo leer el chat. Exporta de nuevo como archivo de texto sin multimedia.", Toast.LENGTH_LONG).show();
                        intent.setAction(Intent.ACTION_MAIN);
                        return;
                    }
                }
            }
            if (text == null || text.trim().isEmpty()) return;
            String sharedName = intent.getStringExtra(Intent.EXTRA_TITLE);
            if (sharedName == null || sharedName.trim().isEmpty()) sharedName = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            if (sharedName != null) {
                sharedName = sharedName.trim();
                if (!sharedName.isEmpty() && sharedName.length() <= 90 && !sharedName.equalsIgnoreCase("WhatsApp") && !sharedName.equals(text.trim())) {
                    text = "Cliente: " + sharedName + "\n" + text;
                }
            }
            pendingSharedText = text;
        }
        if (webView == null) return;
        String encoded = android.util.Base64.encodeToString(pendingSharedText.getBytes(java.nio.charset.StandardCharsets.UTF_8), Base64.NO_WRAP);
        String script = "typeof window.__gcReceiveWhatsAppShare === 'function' && window.__gcReceiveWhatsAppShare('" + encoded + "')";
        webView.evaluateJavascript(script, result -> {
            if (!"true".equals(result)) {
                webView.postDelayed(() -> deliverPendingSharedText(intent), 500);
                return;
            }
            pendingSharedText = null;
            intent.removeExtra(Intent.EXTRA_TEXT);
            intent.removeExtra(Intent.EXTRA_STREAM);
            intent.setClipData(null);
            intent.setAction(Intent.ACTION_MAIN);
        });
    }

    private void deliverPendingSharedText(Intent intent) {
        if (pendingSharedText != null && webView != null) {
            String encoded = Base64.encodeToString(pendingSharedText.getBytes(java.nio.charset.StandardCharsets.UTF_8), Base64.NO_WRAP);
            String script = "typeof window.__gcReceiveWhatsAppShare === 'function' && window.__gcReceiveWhatsAppShare('" + encoded + "')";
            webView.evaluateJavascript(script, result -> {
                if (!"true".equals(result)) {
                    webView.postDelayed(() -> deliverPendingSharedText(intent), 500);
                    return;
                }
                pendingSharedText = null;
                intent.removeExtra(Intent.EXTRA_TEXT);
                intent.removeExtra(Intent.EXTRA_STREAM);
                intent.setClipData(null);
                intent.setAction(Intent.ACTION_MAIN);
            });
        }
    }

    private String readSharedChat(Uri uri) throws IOException {
        final int maxChatBytes = 2 * 1024 * 1024;
        String mime = getContentResolver().getType(uri);
        boolean zipMime = mime != null && (mime.equalsIgnoreCase("application/zip") || mime.equalsIgnoreCase("application/x-zip-compressed"));
        if (mime != null && !mime.toLowerCase(java.util.Locale.ROOT).startsWith("text/") &&
                !mime.equalsIgnoreCase("application/octet-stream") && !zipMime) {
            throw new IOException("Tipo de archivo no compatible");
        }
        try (InputStream input = getContentResolver().openInputStream(uri);
             java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
            if (input == null) throw new IOException("Archivo no disponible");
            byte[] buffer = new byte[8192];
            int total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > maxChatBytes) throw new IOException("El archivo supera el límite permitido");
                output.write(buffer, 0, count);
            }
            byte[] content = output.toByteArray();
            boolean zipContent = zipMime || content.length >= 4 && content[0] == 'P' && content[1] == 'K' &&
                    (content[2] == 3 && content[3] == 4 || content[2] == 5 && content[3] == 6);
            String text;
            if (zipContent) {
                text = readTextFromChatZip(content, maxChatBytes);
            } else {
                text = new String(content, java.nio.charset.StandardCharsets.UTF_8);
            }
            if (text.startsWith("\uFEFF")) text = text.substring(1);
            if (text.trim().isEmpty() || text.indexOf('\u0000') >= 0) throw new IOException("El archivo no contiene un chat de texto válido");
            return text;
        }
    }

    private String readTextFromChatZip(byte[] archive, int maxTextBytes) throws IOException {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(archive));
             java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
            ZipEntry entry;
            byte[] buffer = new byte[8192];
            while ((entry = zip.getNextEntry()) != null) {
                if (entry.isDirectory() || !entry.getName().toLowerCase(java.util.Locale.ROOT).endsWith(".txt")) continue;
                int total = 0;
                int count;
                while ((count = zip.read(buffer)) != -1) {
                    total += count;
                    if (total > maxTextBytes) throw new IOException("El chat supera el límite permitido");
                    output.write(buffer, 0, count);
                }
                return output.toString(java.nio.charset.StandardCharsets.UTF_8.name());
            }
        }
        throw new IOException("No se encontró el texto del chat dentro del archivo");
    }

    private void openReminderScreen() {
        Intent launch = getIntent();
        if (webView == null || !launch.getBooleanExtra(ReminderReceiver.OPEN_MY_DAY, false)) return;
        webView.evaluateJavascript("typeof window.__gcOpenReminders === 'function' && window.__gcOpenReminders()", result -> {
            if ("true".equals(result)) launch.removeExtra(ReminderReceiver.OPEN_MY_DAY);
        });
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            refreshNotificationLabel();
            WhatsAppNotifications.reconnect(this);
            refreshWhatsApp();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        WhatsAppNotifications.watch(null);
        finishCamera(false);
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    public final class AndroidBridge {
        @JavascriptInterface
        public String getNotificationState() {
            return notificationState();
        }

        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(() -> {
                SharedPreferences prefs = getSharedPreferences("android_bridge", MODE_PRIVATE);
                prefs.edit().putBoolean("notification_requested", true).apply();
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_POST_NOTIFICATIONS);
                } else if (notificationsEnabled()) {
                    Toast.makeText(MainActivity.this, "Recordatorios activados.", Toast.LENGTH_SHORT).show();
                } else {
                    Toast.makeText(MainActivity.this, "Activa las notificaciones de Gestión Clientes en Ajustes de Android.", Toast.LENGTH_LONG).show();
                }
                refreshNotificationLabel();
            });
        }

        @JavascriptInterface
        public boolean syncReminderPlan(String input) {
            return ReminderReceiver.replacePlan(MainActivity.this, input);
        }

        @JavascriptInterface
        public void showNotification(String title, String body) {
            runOnUiThread(() -> showNativeNotification(title, body));
        }

        @JavascriptInterface
        public void saveFile(String encoded, String fileName, String mimeType, String requestId) {
            if (encoded == null || encoded.length() > (MAX_DOWNLOAD_BYTES * 4L / 3L) + 16) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "El archivo es demasiado grande.", Toast.LENGTH_LONG).show());
                return;
            }
            final byte[] bytes;
            try {
                bytes = Base64.decode(encoded, Base64.DEFAULT);
            } catch (IllegalArgumentException error) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "No se pudo preparar el archivo.", Toast.LENGTH_LONG).show());
                return;
            }
            if (bytes.length > MAX_DOWNLOAD_BYTES) {
                pendingSaveRequestId = requestId;
                notifySaveResult(false);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "El archivo es demasiado grande.", Toast.LENGTH_LONG).show());
                return;
            }
            runOnUiThread(() -> promptForSave(bytes, fileName, mimeType, requestId));
        }

        @JavascriptInterface
        public boolean sharePdf(String encoded, String fileName) {
            if (encoded == null || encoded.length() > (MAX_DOWNLOAD_BYTES * 4L / 3L) + 16) return false;
            try {
                byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
                if (bytes.length < 5 || bytes.length > MAX_DOWNLOAD_BYTES ||
                        bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-') {
                    return false;
                }
                File root = new File(getCacheDir(), "shared-pdf");
                File[] previous = root.listFiles();
                long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
                if (previous != null) {
                    for (File folder : previous) {
                        File[] files = folder.lastModified() < cutoff ? folder.listFiles() : null;
                        if (files == null) continue;
                        for (File file : files) file.delete();
                        folder.delete();
                    }
                }
                File folder = new File(root, UUID.randomUUID().toString());
                if (!folder.mkdirs()) return false;
                String name = safeFileName(fileName);
                if (!name.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf")) name += ".pdf";
                File pdf = new File(folder, name);
                try (FileOutputStream destination = new FileOutputStream(pdf)) {
                    destination.write(bytes);
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".shared-pdf", pdf);
                Intent share = new Intent(Intent.ACTION_SEND).setType("application/pdf");
                share.putExtra(Intent.EXTRA_STREAM, uri);
                share.setClipData(ClipData.newUri(getContentResolver(), name, uri));
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> {
                    try {
                        startActivity(Intent.createChooser(share, "Compartir PDF"));
                    } catch (ActivityNotFoundException error) {
                        Toast.makeText(MainActivity.this, "No hay una aplicación para compartir el PDF.", Toast.LENGTH_LONG).show();
                    }
                });
                return true;
            } catch (IllegalArgumentException | IOException error) {
                return false;
            }
        }

        private String sanitizeStorageShadow(String snapshot) throws org.json.JSONException {
            org.json.JSONObject input = new org.json.JSONObject(snapshot);
            org.json.JSONObject output = new org.json.JSONObject();
            String key = "gestion_clientes_data_v1";
            String[] keys = {key, key + "_owner", key + "_theme", key + "_reminders", key + "_reminders_shown",
                key + "_sync_base", key + "_replace_cloud_pending", key + "_cloud_at", "gestion_clientes_inbox_v1"};
            java.util.Set<String> allowed = new java.util.HashSet<>(java.util.Arrays.asList(keys));
            java.util.Iterator<String> names = input.keys();
            while (names.hasNext()) {
                String name = names.next();
                Object value = input.opt(name);
                if (value instanceof String && (allowed.contains(name) || name.startsWith("gestion-clientes.quote-draft."))) {
                    output.put(name, value);
                }
            }
            return output.toString();
        }

        @JavascriptInterface
        public String getLocalStorageSnapshot() {
            android.content.SharedPreferences prefs = getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE);
            String raw = prefs.getString(STORAGE_SHADOW_KEY, "{}");
            try {
                String snapshot = sanitizeStorageShadow(raw);
                if (!raw.equals(snapshot)) prefs.edit().putString(STORAGE_SHADOW_KEY, snapshot).apply();
                return snapshot;
            } catch (org.json.JSONException error) { return "{}"; }
        }

        @JavascriptInterface
        public boolean saveLocalStorage(String snapshot) {
            if (snapshot == null || snapshot.length() > MAX_DOWNLOAD_BYTES) return false;
            try {
                String sanitized = sanitizeStorageShadow(snapshot);
                return getSharedPreferences(BRIDGE_PREFS, MODE_PRIVATE)
                        .edit().putString(STORAGE_SHADOW_KEY, sanitized).commit();
            } catch (org.json.JSONException error) {
                return false;
            }
        }

        @JavascriptInterface
        public String getWhatsAppState() {
            return WhatsAppNotifications.state(MainActivity.this);
        }

        @JavascriptInterface
        public String getWhatsAppMessages() {
            return WhatsAppNotifications.waiting(MainActivity.this);
        }

        @JavascriptInterface
        public boolean removeWhatsAppMessages(String ids) {
            return WhatsAppNotifications.remove(MainActivity.this, ids);
        }

        @JavascriptInterface
        public void openWhatsAppSettings(boolean appDetails) {
            runOnUiThread(() -> {
                if (!appDetails) { openWhatsAppAccess(); return; }
                startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", getPackageName(), null)));
            });
        }

        @JavascriptInterface
        public void replyWhatsApp(String conversation, String text, String requestId) {
            runOnUiThread(() -> {
                String current = webView == null ? null : webView.getUrl();
                if (current == null || !(isHostedApp(Uri.parse(current)) || isLocalPage(Uri.parse(current)))) return;
                boolean sent = WhatsAppNotifications.reply(MainActivity.this, conversation, text);
                webView.evaluateJavascript("window.__gcWhatsAppReply && window.__gcWhatsAppReply("
                        + org.json.JSONObject.quote(requestId) + "," + sent + ")", null);
            });
        }

        @JavascriptInterface
        public void requestCameraCapture(boolean capture) {
            cameraRequestedAt = capture ? android.os.SystemClock.elapsedRealtime() : -10000L;
        }

        @JavascriptInterface
        public void printReport() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < 19 || webView == null) {
                    Toast.makeText(MainActivity.this, "La impresión no está disponible en este dispositivo.", Toast.LENGTH_LONG).show();
                    return;
                }
                android.print.PrintManager printManager = (android.print.PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;
                printManager.print(
                        "Gestión Clientes",
                        webView.createPrintDocumentAdapter("Gestión Clientes"),
                        new android.print.PrintAttributes.Builder().build()
                );
            });
        }
    }
}
