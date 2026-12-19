# AtomPanel

Atom Panel is an agentless (no install) multi-server management tool that allows you to manage multiple linux servers without any installation with mobile-first design. It is especially useful for software houses managing a fleet of Linux servers or medium sized SaaS where you are a few clicks away to restart a crashed container, see error logs, manage files, etc.

https://github.com/user-attachments/assets/dba2c210-f409-4943-9b57-06ffc75663bb

## Why it's superior to other alternatives

* Doesn't require any installation on target machine you want to monitor, completely agentless
* Only 1 line command to install \& run. You can even run this locally without deploying it to the cloud
* Designed to be extremely resource efficient, can handle many concurrent connections with barely any increase in CPU/RAM usage.
* Designed to be fundamentally secure from ground up. No database, no logs, nothing is stored. All sensitive information vanish the moment you close your browser tab. [Read security section](##Security)
* Flexible use case, can be used personally or at organizational level with multiple users.
* Dead simple to audit, the source code has been carefully structured to be as easy as possible to understand

## Features

* **System metrics**: monitor CPU, RAM, network and disk I/O in real time
* **File manager**: upload, download, rename, move, copy, delete files
* **Multi-terminal**: run multiple terminal sessions directly from the web app
* **Processes**: view running processes, sort by CPU, memory usage or uptime
* **Docker management**: start, stop, restart and view logs
* **System logs**: Sort system logs by date, time, syslog facilities, priority, message, etc
* **Mobile-first**: Everything is designed with small mobile screens in mind and can be installed as mobile app

## Installation
With docker: `docker compose up -d`  
Without docker: `npm install && npx vite build && node main.js`

## Security

The app uses 'session' to handle connections. When the user initiate a connection, it will send the server login credentials to the backend that will be stored in a hashmap. The server will then generate a random id via CSPRNG as the hashmap key that the user will then use to interact with the server they want to manage. The frontend will also send a 'ping' message every 5 seconds, when the tab closed / connection is lost for over 10 seconds, the 'session' will be automatically destroyed from the backend. It doesn't use traditional browser session as it's not possible to interact with multiple servers via different browser tabs this way. All saved credentials are stored locally in the user browser via localstorage. There is no database on the backend.

This project is AI assisted (mostly on frontend), but **NOT VIBE CODED** to make sure the security, code structure and quality is not compromised.

## Contributing

Planned features by priority:

* File transfer between 2 servers in 1 menu as if it's moving files between 2 local folders
* Media streaming e.g. audio, video, etc from Linux server to web app directly + document viewer
* One click installation e.g. n8n, wordpress, etc with dedicated reverse proxy management menu (caddy only, via caddy api)
