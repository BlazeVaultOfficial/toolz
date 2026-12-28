package place.run.toolz

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import android.content.Intent
import android.net.Uri

private data class Tool(val name: String, val category: String, val path: String)

private val tools = listOf(
    Tool("PDF Merger Pro", "PDF Tools", "pdf-merger.html"),
    Tool("Image Compressor", "Images", "imagecom.html"),
    Tool("OCR Text Scanner", "Images", "ocr.html"),
    Tool("MP4 to MP3", "Media", "mp4mp3.html"),
    Tool("Global TV", "Media", "global-tv.html"),
    Tool("Global Radio", "Media", "global-radio/"),
    Tool("Internet Speed Test", "Utilities", "internet-speed-test.html"),
    Tool("IP Checker", "Utilities", "ip-checker.html"),
    Tool("QR Code Generator", "Utilities", "qrcode.html"),
    Tool("URL Encoder / Decoder", "Utilities", "url-encoder-decoder.html"),
    Tool("JSON Master", "Utilities", "json-master.html"),
    Tool("NIC Checker", "Utilities", "nic-checker.html"),
    Tool("Country Analytics", "Utilities", "country-analytics.html"),
    Tool("Image Privacy Scanner", "Privacy", "image-privacy-scanner-pro.html"),
    Tool("YouTube Downloader", "Media", "youtube-download.html")
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { ToolzApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ToolzApp() {
    var selected by remember { mutableStateOf<Tool?>(null) }
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("All") }
    val categories = listOf("All", "Privacy", "Images", "Media", "Utilities", "PDF Tools")
    val context = LocalContext.current

    BackHandler(enabled = selected != null) { selected = null }

    MaterialTheme(colorScheme = darkColorScheme(
        primary = androidx.compose.ui.graphics.Color(0xFFF59E0B),
        secondary = androidx.compose.ui.graphics.Color(0xFFA855F7),
        background = androidx.compose.ui.graphics.Color(0xFF08080D),
        surface = androidx.compose.ui.graphics.Color(0xFF15151D)
    )) {
        if (selected != null) {
            ToolWebScreen(tool = selected!!, onBack = { selected = null })
        } else {
            Scaffold(
                containerColor = MaterialTheme.colorScheme.background,
                topBar = {
                    TopAppBar(
                        title = { Text("toolz.run.place", style = MaterialTheme.typography.titleLarge) },
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = MaterialTheme.colorScheme.background
                        )
                    )
                }
            ) { padding ->
                Column(Modifier.padding(padding).padding(horizontal = 16.dp)) {
                    Text("TOOLS THAT JUST WORK.", style = MaterialTheme.typography.headlineSmall)
                    Text("Free tools. Fast workflows. No signup.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(16.dp))
                    OutlinedTextField(
                        value = query, onValueChange = { query = it },
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("Search tools") },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                        singleLine = true
                    )
                    Spacer(Modifier.height(10.dp))
                    ScrollableTabRow(selectedTabIndex = categories.indexOf(category), edgePadding = 0.dp) {
                        categories.forEach { item ->
                            Tab(selected = category == item, onClick = { category = item }, text = { Text(item) })
                        }
                    }
                    LazyColumn(contentPadding = PaddingValues(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(tools.filter {
                            (category == "All" || it.category == category) &&
                            it.name.contains(query, ignoreCase = true)
                        }) { tool ->
                            ElevatedCard(onClick = { selected = tool }, modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp)) {
                                    Text(tool.name, style = MaterialTheme.typography.titleMedium)
                                    Text(tool.category, color = MaterialTheme.colorScheme.secondary)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun ToolWebScreen(tool: Tool, onBack: () -> Unit) {
    var webView by remember { mutableStateOf<WebView?>(null) }
    var pageTitle by remember { mutableStateOf(tool.name) }
    BackHandler(enabled = true) {
        if (webView?.canGoBack() == true) webView?.goBack() else onBack()
    }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(pageTitle, maxLines = 1) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { padding ->
        AndroidView(
            modifier = Modifier.fillMaxSize().padding(padding),
            factory = { ctx ->
                WebView(ctx).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    settings.javaScriptCanOpenWindowsAutomatically = false
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                            val uri = request.url
                            val internal = uri.host == "toolz.run.place" && uri.scheme == "https"
                            if (!internal) {
                                view.context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                                return true
                            }
                            return false
                        }
                    }
                    webChromeClient = object : WebChromeClient() {
                        override fun onReceivedTitle(view: WebView, title: String?) {
                            if (!title.isNullOrBlank()) pageTitle = title
                        }
                    }
                    loadUrl("https://toolz.run.place/${tool.path}")
                    webView = this
                }
            },
            update = { webView = it }
        )
    }
}
