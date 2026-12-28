package place.run.toolz

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView

private data class Tool(
    val name: String,
    val category: String,
    val path: String,
    val description: String,
    val icon: androidx.compose.ui.graphics.vector.ImageVector
)

private val toolList = listOf(
    Tool("PDF Merger Pro", "PDF Tools", "pdf-merger.html", "Combine PDF files in a few taps", Icons.Filled.PictureAsPdf),
    Tool("Image Compressor", "Images", "imagecom.html", "Reduce image size with quality control", Icons.Filled.Image),
    Tool("OCR Text Scanner", "Images", "ocr.html", "Extract readable text from images", Icons.Filled.DocumentScanner),
    Tool("MP4 to MP3", "Media", "mp4mp3.html", "Convert video audio into MP3", Icons.Filled.MusicNote),
    Tool("Global TV", "Media", "global-tv.html", "Explore public live TV streams", Icons.Filled.Tv),
    Tool("Global Radio", "Media", "global-radio/", "Listen to radio stations online", Icons.Filled.Radio),
    Tool("Internet Speed Test", "Utilities", "internet-speed-test.html", "Check your connection performance", Icons.Filled.Speed),
    Tool("IP Checker", "Utilities", "ip-checker.html", "View network and IP information", Icons.Filled.Language),
    Tool("QR Code Generator", "Utilities", "qrcode.html", "Create QR codes in seconds", Icons.Filled.QrCode2),
    Tool("URL Encoder / Decoder", "Utilities", "url-encoder-decoder.html", "Encode and decode URL text", Icons.Filled.Link),
    Tool("JSON Master", "Utilities", "json-master.html", "Format and inspect JSON data", Icons.Filled.DataObject),
    Tool("NIC Checker", "Utilities", "nic-checker.html", "Check Sri Lankan NIC date details", Icons.Filled.Badge),
    Tool("Country Analytics", "Utilities", "country-analytics.html", "Explore country information", Icons.Filled.Public),
    Tool("Image Privacy Scanner", "Privacy", "image-privacy-scanner-pro.html", "Inspect image privacy metadata", Icons.Filled.Security),
    Tool("YouTube Downloader", "Media", "youtube-download.html", "Open the Toolz media utility", Icons.Filled.Download)
)

private val ink = Color(0xFF08080D)
private val panel = Color(0xFF15151D)
private val panel2 = Color(0xFF1D1D28)
private val orange = Color(0xFFF59E0B)
private val purple = Color(0xFFA855F7)
private val muted = Color(0xFF9A9AA8)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(8, 8, 13)
        window.navigationBarColor = android.graphics.Color.rgb(8, 8, 13)
        setContent { ToolzApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ToolzApp() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("toolz_app", 0) }
    var favorites by remember {
        mutableStateOf(prefs.getStringSet("favorites", emptySet())?.toSet() ?: emptySet())
    }
    var selected by remember { mutableStateOf<Tool?>(null) }
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("All") }
    var tab by remember { mutableStateOf(0) }
    val categories = listOf("All", "Privacy", "Images", "Media", "Utilities", "PDF Tools")

    fun toggleFavorite(tool: Tool) {
        val next = if (favorites.contains(tool.name)) favorites - tool.name else favorites + tool.name
        favorites = next
        prefs.edit().putStringSet("favorites", next).apply()
    }

    BackHandler(enabled = selected != null || tab != 0) {
        if (selected != null) selected = null else tab = 0
    }

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = orange,
            secondary = purple,
            background = ink,
            surface = panel,
            onBackground = Color.White,
            onSurface = Color.White
        )
    ) {
        if (selected != null) {
            ToolWebScreen(tool = selected!!, onBack = { selected = null })
        } else {
            Scaffold(
                containerColor = ink,
                bottomBar = {
                    NavigationBar(containerColor = Color(0xFF101017), contentColor = Color.White) {
                        val labels = listOf("Home", "Categories", "Favorites", "Settings")
                        val icons = listOf(Icons.Filled.Home, Icons.Filled.GridView, Icons.Filled.Favorite, Icons.Filled.Settings)
                        labels.forEachIndexed { index, label ->
                            NavigationBarItem(
                                selected = tab == index,
                                onClick = { tab = index },
                                icon = { Icon(icons[index], contentDescription = label) },
                                label = { Text(label, fontSize = 10.sp) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = orange,
                                    selectedTextColor = orange,
                                    indicatorColor = Color(0xFF302313),
                                    unselectedIconColor = muted,
                                    unselectedTextColor = muted
                                )
                            )
                        }
                    }
                }
            ) { padding ->
                when (tab) {
                    0 -> HomeScreen(
                        padding = padding,
                        query = query,
                        onQuery = { query = it },
                        category = category,
                        categories = categories,
                        onCategory = { category = it },
                        favorites = favorites,
                        onFavorite = ::toggleFavorite,
                        onOpen = { selected = it }
                    )
                    1 -> CategoriesScreen(
                        padding = padding,
                        categories = categories.drop(1),
                        onChoose = { category = it; tab = 0 }
                    )
                    2 -> ToolListScreen(
                        padding = padding,
                        title = "Your favorites",
                        subtitle = "The tools you saved for quick access.",
                        list = toolList.filter { favorites.contains(it.name) },
                        favorites = favorites,
                        onFavorite = ::toggleFavorite,
                        onOpen = { selected = it }
                    )
                    else -> SettingsScreen(padding = padding)
                }
            }
        }
    }
}

@Composable
private fun HomeScreen(
    padding: PaddingValues,
    query: String,
    onQuery: (String) -> Unit,
    category: String,
    categories: List<String>,
    onCategory: (String) -> Unit,
    favorites: Set<String>,
    onFavorite: (Tool) -> Unit,
    onOpen: (Tool) -> Unit
) {
    val filtered = toolList.filter {
        (category == "All" || it.category == category) &&
            (it.name.contains(query, true) || it.description.contains(query, true))
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(padding),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 12.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("toolz.run.place", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                    Text("YOUR EVERYDAY DIGITAL TOOLKIT", color = muted, fontSize = 9.sp, letterSpacing = 1.6.sp)
                }
                Box(
                    Modifier.size(42.dp).clip(RoundedCornerShape(14.dp))
                        .background(Brush.linearGradient(listOf(orange, purple))),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.Bolt, contentDescription = "Toolz", tint = ink, modifier = Modifier.size(25.dp))
                }
            }
        }
        item {
            Box(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))
                    .background(Brush.linearGradient(listOf(Color(0xFF33200B), Color(0xFF21152F), Color(0xFF171721))))
                    .padding(20.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Surface(color = Color(0x33F59E0B), shape = CircleShape) {
                        Text("✦  TOOLZ PREMIUM EXPERIENCE", color = orange, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                    }
                    Text("Everything useful.\nOne place.", color = Color.White, fontSize = 28.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Fast, simple tools for your everyday digital tasks.", color = Color(0xFFD0C9D8), fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MiniStat("15", "TOOLS")
                        MiniStat("06", "CATEGORIES")
                        MiniStat("FREE", "ACCESS")
                    }
                }
            }
        }
        item {
            OutlinedTextField(
                value = query,
                onValueChange = onQuery,
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Search 15 tools...", color = muted) },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null, tint = orange) },
                trailingIcon = {
                    if (query.isNotEmpty()) IconButton(onClick = { onQuery("") }) {
                        Icon(Icons.Filled.Close, contentDescription = "Clear", tint = muted)
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(17.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = orange,
                    unfocusedBorderColor = Color(0xFF30303B),
                    focusedContainerColor = panel,
                    unfocusedContainerColor = panel
                )
            )
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Explore tools", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("${filtered.size} available", color = muted, fontSize = 11.sp)
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                // Scrollable category chips remain compact on small phones.
                androidx.compose.foundation.lazy.LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(categories) { item ->
                        FilterChip(
                            selected = category == item,
                            onClick = { onCategory(item) },
                            label = { Text(item, fontSize = 11.sp) },
                            leadingIcon = if (category == item) ({ Icon(Icons.Filled.Check, null, modifier = Modifier.size(14.dp)) }) else null,
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = Color(0xFF3A2810),
                                selectedLabelColor = orange,
                                selectedLeadingIconColor = orange
                            )
                        )
                    }
                }
            }
        }
        if (filtered.isEmpty()) {
            item { EmptyState("No tools found", "Try another search or category.") }
        } else {
            items(filtered, key = { it.name }) { tool ->
                ToolCard(tool, favorites.contains(tool.name), { onFavorite(tool) }, { onOpen(tool) })
            }
        }
        item {
            Text("TOOLZ  •  FREE TOOLS. FAST WORKFLOWS.", color = Color(0xFF626270), fontSize = 9.sp, letterSpacing = 1.sp, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        }
    }
}

@Composable
private fun MiniStat(value: String, label: String) {
    Column(Modifier.clip(RoundedCornerShape(12.dp)).background(Color(0x22FFFFFF)).padding(horizontal = 11.dp, vertical = 8.dp)) {
        Text(value, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
        Text(label, color = Color(0xFFBDB5C8), fontSize = 8.sp, letterSpacing = 0.7.sp)
    }
}

@Composable
private fun ToolCard(tool: Tool, favorite: Boolean, onFavorite: () -> Unit, onOpen: () -> Unit) {
    Card(
        onClick = onOpen,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(19.dp),
        colors = CardDefaults.cardColors(containerColor = panel)
    ) {
        Row(Modifier.padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(48.dp).clip(RoundedCornerShape(15.dp))
                    .background(Brush.linearGradient(listOf(Color(0x33F59E0B), Color(0x33A855F7)))),
                contentAlignment = Alignment.Center
            ) {
                Icon(tool.icon, contentDescription = null, tint = orange, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(13.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(tool.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(tool.description, color = muted, fontSize = 11.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(tool.category.uppercase(), color = purple, fontSize = 9.sp, letterSpacing = 1.sp, fontWeight = FontWeight.Bold)
            }
            IconButton(onClick = onFavorite) {
                Icon(if (favorite) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder, contentDescription = "Save favorite", tint = if (favorite) orange else muted)
            }
            Icon(Icons.Filled.ChevronRight, contentDescription = "Open", tint = muted)
        }
    }
}

@Composable
private fun CategoriesScreen(padding: PaddingValues, categories: List<String>, onChoose: (String) -> Unit) {
    Column(Modifier.fillMaxSize().padding(padding).padding(18.dp)) {
        Text("Categories", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
        Text("Find the right tool for the task.", color = muted, fontSize = 13.sp, modifier = Modifier.padding(top = 5.dp, bottom = 18.dp))
        categories.forEach { item ->
            val count = toolList.count { it.category == item }
            Card(
                onClick = { onChoose(item) },
                modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                colors = CardDefaults.cardColors(containerColor = panel),
                shape = RoundedCornerShape(17.dp)
            ) {
                Row(Modifier.padding(17.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.FolderOpen, null, tint = orange)
                    Spacer(Modifier.width(13.dp))
                    Text(item, color = Color.White, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                    Text("$count tools", color = muted, fontSize = 11.sp)
                    Icon(Icons.Filled.ChevronRight, null, tint = muted)
                }
            }
        }
    }
}

@Composable
private fun ToolListScreen(
    padding: PaddingValues,
    title: String,
    subtitle: String,
    list: List<Tool>,
    favorites: Set<String>,
    onFavorite: (Tool) -> Unit,
    onOpen: (Tool) -> Unit
) {
    LazyColumn(Modifier.fillMaxSize().padding(padding), contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text(title, color = Color.White, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold)
            Text(subtitle, color = muted, fontSize = 12.sp)
        }
        if (list.isEmpty()) item { EmptyState("No favorites yet", "Tap the heart on any tool to save it here.") }
        items(list, key = { it.name }) { tool ->
            ToolCard(tool, favorites.contains(tool.name), { onFavorite(tool) }, { onOpen(tool) })
        }
    }
}

@Composable
private fun SettingsScreen(padding: PaddingValues) {
    val context = LocalContext.current
    Column(Modifier.fillMaxSize().padding(padding).padding(18.dp), verticalArrangement = Arrangement.spacedBy(13.dp)) {
        Text("Settings", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
        Text("Your Toolz app information.", color = muted, fontSize = 13.sp)
        Card(colors = CardDefaults.cardColors(containerColor = panel), shape = RoundedCornerShape(20.dp)) {
            Column(Modifier.padding(18.dp)) {
                Text("TOOLZ ANDROID", color = orange, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
                Text("Version 1.1.0", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 7.dp))
                Text("A native app experience powered by Toolz web services.", color = muted, fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
            }
        }
        Card(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://toolz.run.place/"))) }, colors = CardDefaults.cardColors(containerColor = panel), shape = RoundedCornerShape(16.dp)) {
            Row(Modifier.padding(17.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Language, null, tint = purple)
                Spacer(Modifier.width(12.dp))
                Text("Visit Toolz website", color = Color.White, modifier = Modifier.weight(1f))
                Icon(Icons.Filled.OpenInNew, null, tint = muted)
            }
        }
        Text("Privacy-focused • No account required", color = muted, fontSize = 11.sp, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun EmptyState(title: String, subtitle: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = 34.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(Icons.Filled.SearchOff, null, tint = purple, modifier = Modifier.size(34.dp))
        Text(title, color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp))
        Text(subtitle, color = muted, fontSize = 12.sp)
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
        containerColor = ink,
        topBar = {
            TopAppBar(
                title = { Text(pageTitle, maxLines = 1, color = Color.White) },
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = Color.White) }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = ink)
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
