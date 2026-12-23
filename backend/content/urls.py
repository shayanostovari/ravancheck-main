from django.urls import path

from . import views

urlpatterns = [
    path("public/content/", views.public_content, name="public-content"),
    path("public/about/", views.about, name="public-about"),
    path("public/contact/", views.contact_page, name="public-contact"),
    path("public/contact/submit/", views.contact_submit, name="public-contact-submit"),
    path("public/blog/", views.blog, name="public-blog"),
    path("public/articles/", views.articles, name="public-articles"),
    path("public/articles/<slug:slug>/", views.article_detail, name="public-article-detail"),
    path("public/legal/<slug:kind>/", views.legal_document, name="public-legal"),
    path("public/sitemap/", views.sitemap_entries, name="public-sitemap"),
]
