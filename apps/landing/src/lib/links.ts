// The app's links live under this path of the site (the links of the API's
// emails: APP_ORIGIN + APP_BASE_PATH + the screen, #token=… in the fragment).
// prometeo:begin mobile
// The phone opens them in the app, which claims them through the files the
// web image serves under /.well-known/; anywhere else the web image answers
// them with the web app when there is one, or the open-in-app page
// (deploy/web-image/nginx/default.conf.template).
// prometeo:end mobile
// prometeo:begin web
// The web image serves the web app under it.
// prometeo:end web
export const APP_LINKS_PATH = '/app/';
