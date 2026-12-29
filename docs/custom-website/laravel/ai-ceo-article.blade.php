{{-- Goes in resources/views. Put your own page design around it. --}}
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ $post['seo_title'] }}</title>
<meta name="description" content="{{ $post['meta_description'] }}">
<link rel="canonical" href="{{ $url }}">
</head>
<body>
<article>
<h1>{{ $post['title'] }}</h1>
{!! $post['html'] !!}
</article>
</body>
</html>
